import type { Poe2ItemModValues } from '../engine/item-mod-values'
import type { Poe2PieceWish, Poe2PieceWishes, Poe2WishGain } from '../engine/piece-wishes'
import { itemSearch, type SearchGoal } from '../trade/item-search'
import type { TradeQuery } from '../trade/trade-link'
import { worthOf, type OwnToday } from './gain-worth'
import type { BrokenStep } from './index'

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
          .reduce((sum, { now, cap }) => sum + Math.min(gain.by, cap - now), 0)
  }
  const what = step.kind === 'spirit' ? 'spirit' : step.attribute
  return gain.is === 'mend' && gain.what === what ? gain.missing - gain.left : 0
}

/** The worn piece where most of it can come from, by the engine's measure, and what to look for there. */
export function bestFix(
  step: Need,
  all: WishesBySlot,
  /** Already to be changed for something else. */
  taken: ReadonlySet<string>
): { readonly slot: string; readonly wish: Poe2PieceWish } | null {
  const found = [...all].flatMap(([slot, { wishes }]) =>
    taken.has(slot) ? [] : wishes.map((wish) => ({ slot, wish, gives: mends(step, wish) }))
  )
  const [best] = found.filter(({ gives }) => gives > 0).toSorted((a, b) => b.gives - a.gives)
  return best ? { slot: best.slot, wish: best.wish } : null
}

/** What stays short once the pieces of the steps before are bought. */
const solves = (steps: readonly BrokenStep[], wish: Poe2PieceWish): boolean =>
  steps.some((step) => {
    if (!isNeed(step) || mends(step, wish) === 0) {
      return false
    }
    const [fix] = step.buy.wishes
    const given = fix ? mends(step, fix) : 0
    const short =
      step.kind === 'resistance'
        ? step.low.reduce((sum, { now, cap }) => sum + cap - now, 0)
        : step.kind === 'spirit'
          ? step.short
          : step.need - step.now
    return given >= short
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
        .filter((wish) => (knowsDamage || !isDamage(wish.gain)) && !solves(broken, wish))
        .toSorted((a, b) => weighed(slot, b, today) - weighed(slot, a, today))
      const [first] = useful
      const isOut = taken.has(slot) || (!knowsDamage && kindOf(slot) === 'weapon')
      return first && !isOut ? [{ slot, wishes: useful, worth: weighed(slot, first, today) }] : []
    })
    .toSorted((a, b) => b.worth - a.worth)
    .map(({ slot, wishes }) => ({ slot, wishes }))
}

/** A better piece for one place. It must bring all the build would be short of without the worn one,
 *  and whatever `fix` is for on top of it. */
export function searchFor(
  values: Poe2ItemModValues,
  goal: SearchGoal,
  fix?: { readonly step: Need; readonly wish: Poe2PieceWish | null }
): TradeQuery {
  const { keep } = values
  if (!fix) {
    return itemSearch(values, { goal })
  }
  const { step, wish } = fix
  const resistances = { ...keep.resistances }
  const attributes = { ...keep.attributes }
  let { spirit } = keep
  if (step.kind === 'resistance') {
    for (const { element, now, cap } of step.low) {
      const gain = wish?.gain.is === 'number' && wish.gain.what.includes(element) ? wish.gain.by : 0
      resistances[element] += Math.ceil(Math.min(wish ? gain : SOME, cap - now))
    }
  } else {
    const short = step.kind === 'spirit' ? step.short : Math.ceil(step.need - step.now)
    const more = wish ? Math.ceil(mends(step, wish)) : short
    if (step.kind === 'spirit') {
      spirit += more
    } else {
      attributes[step.attribute] += more
    }
  }
  return itemSearch({ ...values, keep: { resistances, attributes, spirit } }, { goal })
}

/** Of each resistance that is short, without a measured line to go by. */
const SOME = 10
