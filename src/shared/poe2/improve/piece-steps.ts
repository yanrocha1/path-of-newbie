import type { Poe2ItemModValues } from '../engine/item-mod-values'
import type { Poe2PieceWish, Poe2PieceWishes, Poe2WishGain } from '../engine/piece-wishes'
import { itemSearch, type SearchGoal } from '../trade/item-search'
import type { TradeQuery } from '../trade/trade-link'
import { worthOf, type OwnToday } from './gain-worth'
import type { BrokenStep, ShortResistance } from './index'

/** What the engine said of each worn piece, by its place. */
export type WishesBySlot = ReadonlyMap<string, Poe2PieceWishes>

type Kind = 'weapon' | 'armour' | 'other'
const ARMOUR: readonly string[] = ['Helmet', 'Body Armour', 'Gloves', 'Boots']
const kindOf = (slot: string): Kind =>
  slot.startsWith('Weapon 1') ? 'weapon' : ARMOUR.includes(slot) ? 'armour' : 'other'

/** A weapon is for hitting and an armour for lasting: the same gain counts less in the wrong one, for
 *  that kind of piece has more of the other to give. */
const WEIGHT: Readonly<Record<Kind, { readonly damage: number; readonly defence: number }>> = {
  weapon: { damage: 1, defence: 0.25 },
  armour: { damage: 0.5, defence: 1 },
  other: { damage: 1, defence: 1 }
}
const GOAL: Readonly<Record<Kind, SearchGoal>> = {
  weapon: 'damage',
  armour: 'toughness',
  other: 'both'
}

const isDamage = (gain: Poe2WishGain): boolean => gain.is === 'share' && gain.what === 'damage'

const weighed = (slot: string, { gain }: Poe2PieceWish, today: OwnToday | null): number =>
  worthOf(gain, today) * WEIGHT[kindOf(slot)][isDamage(gain) ? 'damage' : 'defence']

/** By what the new piece is judged on the site. Nothing is said of a damage nobody can calculate. */
export const goalIn = (slot: string, knowsDamage: boolean): SearchGoal =>
  knowsDamage ? GOAL[kindOf(slot)] : 'toughness'

type Need = Extract<BrokenStep, { kind: 'attribute' | 'spirit' | 'resistance' }>
const isNeed = (step: BrokenStep): step is Need =>
  step.kind === 'attribute' || step.kind === 'spirit' || step.kind === 'resistance'

/** How much of what is missing one mod gives; 0 when it is for something else. */
export function mends(step: Need, { gain }: Poe2PieceWish): number {
  if (step.kind === 'resistance') {
    return gain.is !== 'number'
      ? 0
      : step.low
          .filter(({ element }) => gain.what.includes(element))
          .reduce((sum, { now, enough }) => sum + Math.min(gain.by, enough - now), 0)
  }
  const what = step.kind === 'spirit' ? 'spirit' : step.attribute
  return gain.is === 'mend' && gain.what === what ? gain.missing - gain.left : 0
}

type Resistance = Extract<BrokenStep, { kind: 'resistance' }>

const risesWith = ({ element }: ShortResistance, { gain }: Poe2PieceWish): number =>
  gain.is === 'number' && gain.what.includes(element) ? gain.by : 0

/** The ones the search of the step asks for, the lowest first: without a measured line, only that. */
export const askedResistances = ({ low, buy }: Resistance): readonly ShortResistance[] =>
  buy.wishes.length > 0
    ? low.filter((one) => buy.wishes.some((wish) => risesWith(one, wish) > 0))
    : low.slice(0, 1)

/** The worn piece where it can come from, by the engine's measure, and what to look for there. Of the
 *  resistances the lowest one rules, with the others that fit in the same piece. */
export function bestFix(
  step: Need,
  all: WishesBySlot,
  /** Already to be changed for something else. */
  taken: ReadonlySet<string>
): { readonly slot: string; readonly wishes: readonly Poe2PieceWish[] } | null {
  const lowest = (wish: Poe2PieceWish): number =>
    step.kind === 'resistance' ? step.low.findIndex((one) => risesWith(one, wish) > 0) : 0
  const found = [...all].flatMap(([slot, { wishes }]) => {
    const covered = new Set<number>()
    const useful = wishes
      .filter((wish) => mends(step, wish) > 0)
      .toSorted((a, b) => lowest(a) - lowest(b) || mends(step, b) - mends(step, a))
      // One line for each: a second one for the same would only make the piece harder to find.
      .filter((wish) => !covered.has(lowest(wish)) && covered.add(lowest(wish)))
    const [first] = useful
    const gives = useful.reduce((sum, wish) => sum + mends(step, wish), 0)
    return first && !taken.has(slot) ? [{ slot, wishes: useful, first: lowest(first), gives }] : []
  })
  const [best] = found.toSorted((a, b) => a.first - b.first || b.gives - a.gives)
  return best ? { slot: best.slot, wishes: best.wishes } : null
}

/** What stays short once the pieces of the steps before are bought. */
const solves = (steps: readonly BrokenStep[], wish: Poe2PieceWish): boolean =>
  steps.some((step) => {
    if (!isNeed(step) || mends(step, wish) === 0) {
      return false
    }
    // What a resistance still lacks after it may be looked for in another piece.
    return (
      step.kind !== 'resistance' ||
      step.low
        .filter((one) => risesWith(one, wish) > 0)
        .every(
          (one) =>
            step.buy.wishes.reduce((sum, given) => sum + risesWith(one, given), 0) >=
            one.enough - one.now
        )
    )
  })

/** The worn pieces worth changing, the one that helps this build most first, each with its best line
 *  first. */
export function pieceOrder(
  all: WishesBySlot,
  known: {
    readonly today: OwnToday | null
    readonly knowsDamage: boolean
    readonly broken: readonly BrokenStep[]
  }
): readonly { readonly slot: string; readonly wishes: readonly Poe2PieceWish[] }[] {
  const { today, knowsDamage, broken } = known
  const taken = new Set(
    broken.flatMap((step) => ('buy' in step && step.buy.wishes.length > 0 ? [step.buy.slot] : []))
  )
  return [...all]
    .flatMap(([slot, { wishes }]) => {
      const useful = wishes
        .filter(
          (wish) =>
            (knowsDamage || !isDamage(wish.gain)) &&
            // The search of a piece asks for no attribute nor Spirit: that is of the step for it.
            wish.gain.is !== 'mend' &&
            !solves(broken, wish)
        )
        .toSorted((a, b) => weighed(slot, b, today) - weighed(slot, a, today))
      const [first] = useful
      const isOut = taken.has(slot) || (!knowsDamage && kindOf(slot) === 'weapon')
      return first && !isOut ? [{ slot, wishes: useful, worth: weighed(slot, first, today) }] : []
    })
    .toSorted((a, b) => b.worth - a.worth)
    .map(({ slot, wishes }) => ({ slot, wishes }))
}

/** What has to be found even if the person has every bonus nobody knows of. */
export const shortAtBest = (step: Exclude<Need, { kind: 'resistance' }>): number =>
  Math.ceil((step.kind === 'spirit' ? step.short : step.need - step.now) - (step.maybe ?? 0))

/** A better piece for one place. It must bring all the build would be short of without the worn one,
 *  and whatever `fix` is for on top of it. */
export function searchFor(values: Poe2ItemModValues, goal: SearchGoal, fix?: Need): TradeQuery {
  const { keep } = values
  if (!fix) {
    return itemSearch(values, { goal })
  }
  const [wish = null] = fix.buy.wishes
  const resistances = { ...keep.resistances }
  const attributes = { ...keep.attributes }
  let { spirit } = keep
  if (fix.kind === 'resistance') {
    for (const one of askedResistances(fix)) {
      const gain = fix.buy.wishes.reduce((sum, each) => sum + risesWith(one, each), 0)
      resistances[one.element] += Math.ceil(Math.min(gain || SOME, one.cap - one.now))
    }
  } else {
    const short = shortAtBest(fix)
    const more = wish ? Math.ceil(mends(fix, wish)) : short
    if (fix.kind === 'spirit') {
      spirit += more
    } else {
      attributes[fix.attribute] += more
    }
  }
  return itemSearch({ ...values, keep: { resistances, attributes, spirit } }, { goal })
}

/** Of the lowest resistance, without a measured line to go by. */
const SOME = 10
