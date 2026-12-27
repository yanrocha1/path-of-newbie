import type {
  Poe2BuildPlan,
  Poe2MeasuredPlan,
  Poe2OptimizeOptions,
  Poe2PieceVerdict,
  Poe2PlannedPiece,
  Poe2PlanPiece,
  Poe2ReadPiece
} from '../../../shared/poe2/engine'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import {
  losesNothing,
  piecePairs,
  piecesNear,
  priceOf,
  type PieceOption,
  type PieceSet
} from '../../../shared/poe2/upgrades'
import { withItems, type MeasurePlans } from './build-optimizer-prune'
import type { OpenSocket } from './build-optimizer-tree'
import { readPieces, type SendToEngine } from './pob-engine-readings'

const MOST_CANDIDATES = 60
const LONGEST_TEXT = 5000
/** Pieces that go on after each one was measured by itself. */
const SHORTLIST = 10
const PAIRED = 8
/** Jewels tried in every socket still to take, after each one was tried in the closest. */
const FAR_JEWELS = 3
const FAR_PLANS = 2
/** Jewels that open the tree are only worth what the search then finds, so each one takes a search. */
const OPENERS = 4
const OPENER_PLACES = 2

type FarOption = PieceOption & { readonly path: readonly number[] }
type OpenerOption = FarOption & { readonly opens: number }

type Judge = {
  readonly measure: MeasurePlans
  readonly net: (plan: Poe2MeasuredPlan) => number
}

/** The pieces the person pasted, and the search for the ones worth wearing together. */
export class PieceChoice {
  private readonly pieces: readonly Poe2ReadPiece[]
  private readonly options: readonly PieceOption[]
  private readonly budget: number
  private shortlist: readonly PieceOption[] | null = null
  private readonly alone = new Map<PieceOption, Poe2MeasuredPlan>()
  /** The best whole plan found around each jewel that opens the tree. */
  private readonly opened = new Map<PieceOption, Poe2MeasuredPlan>()
  /** Jewels in sockets still to take, the closest socket first. */
  private readonly far: readonly FarOption[]
  private readonly openers: readonly OpenerOption[]

  private constructor(pieces: readonly Poe2ReadPiece[], options: Poe2OptimizeOptions) {
    const texts = (options.candidates ?? []).map(({ raw }) => raw)
    this.pieces = pieces
    this.budget = options.budget ?? Infinity
    const all = pieces.flatMap(({ places }, candidate) =>
      // The same text twice is the same piece pasted twice.
      texts.indexOf(texts[candidate]) < candidate
        ? []
        : places
            .filter(({ refused }) => refused === null)
            .map(({ slot, path, opens }) => ({
              slot,
              raw: texts[candidate],
              candidate,
              price: Math.max(0, options.candidates?.[candidate].price ?? 0),
              path,
              opens
            }))
    )
    this.openers = all.flatMap((one) => (one.opens === null ? [] : [{ ...one, opens: one.opens }]))
    this.options = all.filter(({ path, opens }) => path.length === 0 && opens === null)
    this.far = all.filter(({ path, opens }) => path.length > 0 && opens === null)
  }

  /** Null when there is nothing to choose from, or too much of it. */
  static async read(send: SendToEngine, options: Poe2OptimizeOptions): Promise<PieceChoice | null> {
    const texts = (options.candidates ?? []).map(({ raw }) => raw)
    if (texts.length === 0) {
      return null
    }
    if (texts.length > MOST_CANDIDATES || texts.some((raw) => raw.length > LONGEST_TEXT)) {
      throw new RangeError('too many pieces to choose from')
    }
    return new PieceChoice(await readPieces(send, texts), options)
  }

  /** The best plan that loses nothing, and the ones the tree may still make good. */
  async choose(
    from: Poe2MeasuredPlan,
    { measure, net }: Judge
  ): Promise<{
    readonly best: Poe2MeasuredPlan
    readonly refused: readonly Poe2MeasuredPlan[]
  }> {
    let best = from
    const refused: Poe2MeasuredPlan[] = []
    const tryAll = async (sets: readonly PieceSet[]): Promise<boolean> => {
      const before = best
      const results = await measure(sets.map((items) => withItems(from.plan, items)))
      for (const one of results) {
        if (one && !losesNothing(one)) {
          refused.push(one)
        } else if (one && net(one) > net(best) + 1e-6) {
          best = one
        }
      }
      return best !== before
    }
    const climb = async (options: readonly PieceOption[]): Promise<void> => {
      while (await tryAll(piecesNear(options, this.setOf(best.plan), this.budget))) {
        // Each pass starts from the set the last one chose.
      }
    }

    if (!this.shortlist) {
      this.shortlist = await this.measureAlone(from.plan, { measure, net })
      await climb(this.shortlist)
      if (await tryAll(piecePairs(this.shortlist.slice(0, PAIRED), this.budget))) {
        await climb(this.shortlist)
      }
    } else {
      await climb(this.shortlist)
    }
    return {
      best,
      refused: refused.filter((one) => net(one) > net(best)).toSorted((a, b) => net(b) - net(a))
    }
  }

  /** Half of the list is for pieces that lose nothing, since what the others take may never be paid. */
  private async measureAlone(
    plan: Poe2BuildPlan,
    { measure, net }: Judge
  ): Promise<readonly PieceOption[]> {
    const results = await measure(this.options.map((option) => withItems(plan, [option])))
    this.options.forEach((option, at) => {
      const one = results[at]
      if (one) {
        this.alone.set(option, one)
      }
    })
    const ranked = [...this.alone]
      .filter(([{ price }]) => price <= this.budget)
      .toSorted(([, a], [, b]) => net(b) - net(a))
    const safe = ranked.filter(([, one]) => losesNothing(one)).slice(0, SHORTLIST / 2)
    const others = ranked.filter((one) => !safe.includes(one)).slice(0, SHORTLIST - safe.length)
    return [...safe, ...others].toSorted(([, a], [, b]) => net(b) - net(a)).map(([one]) => one)
  }

  get hasFarPlaces(): boolean {
    return this.far.length > 0 || this.openers.length > 0
  }

  /** What stays in the plan next to one more jewel: the game takes only so many of some uniques. */
  private besides(worn: PieceSet, { candidate }: PieceOption): PieceSet {
    const { limit } = this.pieces[candidate]
    if (!limit) {
      return worn
    }
    const alike = worn.filter((one) => this.pieces[one.candidate].limit?.name === limit.name)
    const over = alike.slice(0, Math.max(0, alike.length + 1 - limit.most))
    return worn.filter((one) => !over.includes(one))
  }

  /** Plans with a jewel that lets passives in without a path, before any of them is taken. */
  withOpeners({ plan }: Poe2MeasuredPlan, openSocket: OpenSocket): readonly Poe2BuildPlan[] {
    const worn = this.setOf(plan)
    return this.openers
      .filter(
        (option) =>
          option.price <= this.budget - priceOf(this.besides(worn, option)) &&
          !worn.some(
            ({ candidate, slot }) => candidate === option.candidate || slot === option.slot
          )
      )
      .toSorted((a, b) => b.opens - 2 * b.path.length - (a.opens - 2 * a.path.length))
      .filter(
        ({ candidate }, at, all) =>
          all.slice(0, at).filter((one) => one.candidate === candidate).length < OPENER_PLACES
      )
      .slice(0, OPENERS)
      .flatMap((one) => {
        const tree = one.path.length > 0 ? openSocket(one.path) : plan
        const { add, remove, attributes, mainOnly } = tree ?? plan
        const base = withItems(plan, [...this.besides(worn, one), one])
        return tree ? [{ ...base, add, remove, attributes, mainOnly }] : []
      })
  }

  noteOpener(found: Poe2MeasuredPlan, net: Judge['net']): void {
    const option = this.setOf(found.plan).find((one) => this.openers.some((own) => own === one))
    const known = option && this.opened.get(option)
    if (option && (!known || net(found) > net(known))) {
      this.opened.set(option, found)
    }
  }

  /** The best jewels in sockets the tree does not have yet. `openSocket` takes the way there and pays
   *  for it with the points worth least, in the tree of the plan or in the one of today. */
  async inClosedSockets(
    from: Poe2MeasuredPlan,
    openSocket: OpenSocket,
    { measure, net }: Judge
  ): Promise<readonly Poe2MeasuredPlan[]> {
    const worn = this.setOf(from.plan)
    const left = this.budget - priceOf(worn)
    const free = this.far.filter(
      ({ candidate, price, slot }) =>
        price <= left && !worn.some((one) => one.candidate === candidate || one.slot === slot)
    )
    const trees = new Map(free.map(({ slot, path }) => [slot, path]))
    const paid = new Map([...trees].map(([slot, path]) => [slot, openSocket(path)]))
    const options = free.filter(({ slot }) => paid.get(slot))
    const tryAll = async (list: readonly FarOption[]) => {
      const results = await measure(
        list.map((one) => ({
          ...withItems(from.plan, [...from.plan.items, one]),
          ...paid.get(one.slot)
        }))
      )
      return list
        .flatMap((option, at) => {
          const plan = results[at]
          return plan ? [{ option, plan }] : []
        })
        .toSorted((a, b) => net(b.plan) - net(a.plan))
    }
    const closest = await tryAll(
      options.filter(
        ({ candidate }, at) => options.findIndex((one) => one.candidate === candidate) === at
      )
    )
    const byItself = closest.flatMap(({ option }) => {
      const tree = this.alone.has(option) ? null : openSocket(option.path, true)
      return tree ? [{ option, plan: withItems({ ...UNCHANGED_PLAN, ...tree }, [option]) }] : []
    })
    const results = await measure(byItself.map(({ plan }) => plan))
    byItself.forEach(({ option }, at) => results[at] && this.alone.set(option, results[at]))
    const jewels = closest.slice(0, FAR_JEWELS).map(({ option }) => option.candidate)
    const found = await tryAll(options.filter(({ candidate }) => jewels.includes(candidate)))
    // Another tree around the socket may still pay better for it.
    return found.slice(0, FAR_PLANS).map(({ plan }) => plan)
  }

  private optionOf(piece: Poe2PlanPiece): PieceOption {
    return [...this.options, ...this.far, ...this.openers].find(
      ({ slot, raw }) => slot === piece.slot && raw === piece.raw
    )!
  }

  private setOf(plan: Poe2BuildPlan): PieceSet {
    return plan.items.map((piece) => this.optionOf(piece))
  }

  spent(plan: Poe2BuildPlan): number {
    return priceOf(this.setOf(plan))
  }

  /** `shares` is what each piece of the plan gives, in its order. */
  describe(plan: Poe2BuildPlan, shares: readonly number[]): readonly Poe2PlannedPiece[] {
    return this.setOf(plan).flatMap(({ candidate, slot, price }, at) => {
      const { name, unread, places } = this.pieces[candidate]
      const place = places.find((one) => one.slot === slot)
      if (!place) {
        return []
      }
      const { refused: _refused, ...where } = place
      return [{ ...where, candidate, name: name ?? '', unread, price, share: shares[at] ?? 0 }]
    })
  }

  verdicts(plan: Poe2BuildPlan, net: Judge['net']): readonly Poe2PieceVerdict[] {
    const chosen = new Set(this.setOf(plan).map(({ candidate }) => candidate))
    const bestOf = (measured: ReadonlyMap<PieceOption, Poe2MeasuredPlan>, candidate: number) =>
      [...measured]
        .filter(([option]) => option.candidate === candidate)
        .toSorted(
          ([, a], [, b]) => Number(losesNothing(b)) - Number(losesNothing(a)) || net(b) - net(a)
        )
        .map(([{ slot, price }, { gain, worse, lacks }]) => ({
          price,
          change: { slot, gain, worse, lacks }
        }))[0]
    return this.pieces.map(({ name, unread, places }, candidate) => {
      const alone = bestOf(this.alone, candidate)
      const wholePlan = bestOf(this.opened, candidate)
      const fits = places.some(({ refused }) => refused === null)
      const reason = name === null ? 'not-recognised' : (places[0]?.refused ?? 'wrong-slot')
      const affordable = ((alone ?? wholePlan)?.price ?? 0) <= this.budget
      return {
        name,
        unread,
        status: chosen.has(candidate)
          ? 'chosen'
          : !fits
            ? 'refused'
            : affordable
              ? 'not-chosen'
              : 'over-budget',
        refused: fits ? null : reason,
        alone: alone?.change ?? null,
        wholePlan: wholePlan?.change ?? null
      }
    })
  }
}
