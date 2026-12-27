import type {
  Poe2AnointValue,
  Poe2BuildPlan,
  Poe2MeasuredPlan,
  Poe2OptimizeOptions,
  Poe2PlannedAnoint,
  Poe2PlannedRune
} from '../../../shared/poe2/engine'
import {
  losesNothing,
  socketSets,
  worthOf,
  type SocketOption,
  type SocketPlace
} from '../../../shared/poe2/upgrades'
import { raiseMargins } from './build-optimizer-margins'
import { ANOINT_COST, RUNE_COST, type MeasurePlans } from './build-optimizer-prune'
import type { CraftEffects, CraftOption } from './pob-engine-crafts'
import { anointValues, craftEffects, numbersWith, type SendToEngine } from './pob-engine-readings'

const SETS_MEASURED = 10
const MOST_TRIES = 3
const ANOINTS_MEASURED = 16
const OTHER_ANOINTS = 3

type Judge = {
  readonly measure: MeasurePlans
  readonly net: (plan: Poe2MeasuredPlan) => number
}
/** A place and the change to the plan that each of its options makes. */
type Place = SocketPlace & { readonly put: (option: string) => Partial<Craft> }
type Craft = { readonly rune: Poe2BuildPlan['runes'][number]; readonly anoint: string }

/** Runes for every socket and, when asked, the anointment of the amulet, on the pieces a plan wears.
 *  With `only`, just the runes of that slot, in a piece the person does not have on yet. */
export class CraftChoice {
  private readonly known = new Map<string, CraftEffects>()
  private readonly send: SendToEngine
  private readonly options: Poe2OptimizeOptions
  private readonly anoints: readonly Poe2AnointValue[]
  private readonly only: string | undefined

  private constructor(
    send: SendToEngine,
    options: Poe2OptimizeOptions,
    anoints: readonly Poe2AnointValue[],
    only: string | undefined
  ) {
    this.send = send
    this.options = options
    this.anoints = anoints
    this.only = only
  }

  static async read(
    send: SendToEngine,
    options: Poe2OptimizeOptions,
    minion: boolean,
    only?: string
  ): Promise<CraftChoice> {
    const found = options.anoint ? await anointValues(send) : null
    const ranked = (found ?? []).toSorted(
      (a, b) => worthOf(b.gain, options.goal, minion) - worthOf(a.gain, options.goal, minion)
    )
    return new CraftChoice(send, options, ranked.slice(0, ANOINTS_MEASURED), only)
  }

  /** The best runes and anointment for what the plan wears. */
  async choose(from: Poe2MeasuredPlan, { measure, net }: Judge): Promise<Poe2MeasuredPlan> {
    const around = await this.effectsAround(from.plan)
    if (!around) {
      return from
    }
    const { options, places } = placesOf(around, this.only !== undefined)
    const names = optionsOf(around)
    let margins: Readonly<Record<string, number>> = {}
    let best = from
    for (let tries = 0; tries < MOST_TRIES && places.length > 0; tries += 1) {
      const sets = socketSets(around, options, places, {
        goal: this.options.goal,
        keep: SETS_MEASURED,
        margins,
        used: around.used
      })
      const plans = sets.map((set) => {
        const crafts = set.flatMap((at, index) =>
          at === null || at === places[index].now ? [] : [places[index].put(names[at].name)]
        )
        const runes = crafts.flatMap(({ rune }) => (rune ? [rune] : []))
        const anoint = crafts.find((craft) => craft.anoint !== undefined)?.anoint ?? null
        return { ...from.plan, runes, anoint }
      })
      const results = await measure(plans)
      const refused = results.filter((one) => one && !losesNothing(one) && net(one) > net(best))
      for (const one of results) {
        best = one && losesNothing(one) && net(one) > net(best) ? one : best
      }
      if (refused.length === 0) {
        break
      }
      margins = raiseMargins(
        margins,
        refused.flatMap((one) => (one ? [one] : []))
      )
    }
    return best
  }

  /** The same plan with the other anointments that come closest: the tree was chosen around this one,
   *  and may be better around another. */
  async otherAnoints(
    from: Poe2MeasuredPlan,
    { measure, net }: Judge
  ): Promise<readonly Poe2BuildPlan[]> {
    const around = await this.effectsAround(from.plan)
    const amulet = around && placesOf(around, this.only !== undefined).amulet
    const names = around && amulet ? amulet.options.map((at) => optionsOf(around)[at].name) : []
    const others = names.filter((name) => name !== (from.plan.anoint ?? around?.anointNow))
    const results = await measure(
      others.map((name) => ({ ...from.plan, anoint: name === around?.anointNow ? null : name }))
    )
    return results
      .flatMap((one) => (one ? [one] : []))
      .toSorted((a, b) => net(b) - net(a))
      .slice(0, OTHER_ANOINTS)
      .map(({ plan }) => plan)
  }

  /** What each rune adds is close enough to choose by after the rest of the plan changed; only the
   *  numbers the sums start from have to be exact. */
  private async effectsAround(plan: Poe2BuildPlan): Promise<CraftEffects | null> {
    const key = JSON.stringify(plan.items)
    const known = this.known.get(key)
    if (known) {
      const runes = known.slots.flatMap(({ slot, sockets }) =>
        sockets.flatMap(({ open }, at) => (open ? [{ slot, socket: at + 1, rune: 'None' }] : []))
      )
      const anoint = known.anoints.length > 0 ? '' : null
      const before = await numbersWith({ ...plan, runes, anoint })(this.send)
      return { ...known, before }
    }
    const effects = await craftEffects(plan, {
      rare: this.options.rareRunes ?? false,
      anoints: this.anoints.map(({ name }) => name),
      only: this.only
    })(this.send)
    if (effects) {
      this.known.set(key, effects)
    }
    return effects
  }

  /** The names of what comes out are only known for pieces read before. */
  async readFor(plan: Poe2BuildPlan): Promise<void> {
    if (!this.effectsOf(plan)) {
      await this.effectsAround(plan)
    }
  }

  private effectsOf(plan: Poe2BuildPlan): CraftEffects | undefined {
    return this.known.get(JSON.stringify(plan.items))
  }

  /** `shares` is what each rune of the plan gives, in its order. */
  describeRunes(plan: Poe2BuildPlan, shares: readonly number[]): readonly Poe2PlannedRune[] {
    const slots = this.effectsOf(plan)?.slots ?? []
    return plan.runes.map(({ slot, socket, rune }, at) => {
      const place = slots.find((one) => one.slot === slot)
      return {
        slot,
        socket,
        out: place?.sockets[socket - 1]?.now ?? null,
        in: rune,
        lines: place?.options.find(({ name }) => name === rune)?.lines ?? [],
        share: shares[at] ?? 0
      }
    })
  }

  describeAnoint(plan: Poe2BuildPlan, share: number): Poe2PlannedAnoint | null {
    const chosen = this.anoints.find(({ name }) => name === plan.anoint)
    return chosen
      ? {
          out: this.effectsOf(plan)?.anointNow ?? null,
          in: chosen.name,
          stats: chosen.stats,
          recipe: chosen.recipe,
          share
        }
      : null
  }
}

const optionsOf = ({ slots, anoints }: CraftEffects): readonly CraftOption[] => [
  ...slots.flatMap(({ options }) => options),
  ...anoints
]

/** Every place that can change. One whose rune or anointment PoB2 does not see stays as it is, unless
 *  it comes in a new piece: then doing nothing for the person is no loss. */
function placesOf(
  effects: CraftEffects,
  isNew: boolean
): {
  readonly options: readonly SocketOption[]
  readonly places: readonly Place[]
  readonly amulet: Place | null
} {
  const all = optionsOf(effects)
  const helps = ({ delta }: CraftOption): boolean => delta !== null && Object.keys(delta).length > 0
  const place = (
    options: readonly CraftOption[],
    now: string | null,
    put: Place['put']
  ): Place | null => {
    const today = options.find(({ name }) => name === now)
    if (now !== null && !today) {
      return null
    }
    const stays = !isNew && today !== undefined && !helps(today)
    const fits = stays ? [today] : options.filter(helps)
    return {
      options: fits.map((one) => all.indexOf(one)),
      now: today ? all.indexOf(today) : null,
      put
    }
  }
  const sockets = effects.slots.flatMap(({ slot, sockets: here, options }) =>
    here.flatMap(({ open, now }, at) =>
      open ? [place(options, now, (rune) => ({ rune: { slot, socket: at + 1, rune } }))] : []
    )
  )
  const amulet =
    effects.anoints.length > 0
      ? place(effects.anoints, effects.anointNow, (anoint) => ({ anoint }))
      : null
  const anoints = new Set(effects.anoints)
  return {
    options: all.map((one) => ({
      delta: one.delta ?? {},
      limitKey: one.limitKey,
      limit: one.limit,
      cost: anoints.has(one) ? ANOINT_COST : RUNE_COST
    })),
    places: [...sockets, amulet].filter((one) => one !== null),
    amulet
  }
}
