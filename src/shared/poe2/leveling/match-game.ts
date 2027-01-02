import type { Poe2Attributes, Poe2CalculatedStats } from '../engine'
import { CAMPAIGN } from './campaign-table'
import {
  bonusStep,
  MATCHED_NUMBERS,
  withoutYesOf,
  type LevelingMarks,
  type MatchedNumber
} from './leveling-saved'
import type { LevelingActId } from './leveling-types'
import { CHOICES, type PersonRewards } from './person-rewards'

/** What the game shows on the panel of the character: the resistances without their cap. */
export type GameNumbers = Readonly<Record<MatchedNumber, number | null>>
export type SaidGame = GameNumbers & { readonly attributes: Poe2Attributes | null }

/** As the panel of the game writes them: the resistances before their cap. */
export function gameNumbersOf({ resources, resistances }: Poe2CalculatedStats): GameNumbers {
  const whole = ({ value, overCap }: { value: number | null; overCap: number | null }) =>
    value === null ? null : Math.round(value + (overCap ?? 0))
  return {
    fire: whole(resistances.fire),
    cold: whole(resistances.cold),
    lightning: whole(resistances.lightning),
    spirit: resources.spirit,
    mana: resources.mana,
    energyShield: resources.energyShield
  }
}

/** What the numbers read in the game say of some bonuses: the option taken, or whether they have it. */
export type FoundBonuses = Readonly<Record<string, string | boolean>>
export type Matched = {
  readonly bonuses: FoundBonuses
  /** Explained by what the app knows with those bonuses. */
  readonly fits: readonly MatchedNumber[]
  /** No bonus makes up the difference: it is of a piece or a jewel. */
  readonly unfit: readonly MatchedNumber[]
}

/** What the main process answers: `false` when nothing was kept. */
export type MatchAnswer = false | { readonly unfit: readonly MatchedNumber[] }

const ELEMENTS = [
  { number: 'fire', fixed: 'a3-fogo', chosen: 'a4-tat-fogo', option: 'fire' },
  { number: 'cold', fixed: 'a1-frio', chosen: 'a4-tat-frio', option: 'cold' },
  { number: 'lightning', fixed: 'a2-raio', chosen: 'a4-tat-raio', option: 'lightning' }
] as const
const EVERY_ELEMENT = 'fim-res'
const SPIRITS = ['a1-spirit', 'a3-spirit', 'a5-spirit', 'fim-spirit'] as const
const MANAS = ['a4-mana', 'fim-vida'] as const
const DEFENCE = 'a4-licao'

const rewardOf = (id: string) => CAMPAIGN.rewards.find((one) => one.id === id)!
const hasOf = ({ has }: PersonRewards, id: string): boolean =>
  has.some(({ node }) => node === rewardOf(id).node)
const gaveOf = (known: PersonRewards, id: string, option: string): boolean =>
  known.has.some(({ effectId }) => effectId === CHOICES[`${id}/${option}`]!.effectId)

/** One of after the campaign that they never had is not said again: it is still to come. */
const answers = (
  known: PersonRewards,
  all: readonly (readonly [string, string | boolean])[]
): FoundBonuses =>
  Object.fromEntries(
    all.filter(([id, found]) => found !== false || rewardOf(id).level !== null || hasOf(known, id))
  )

/** How unlikely: one everybody can take not taken weighs more than one of after the campaign taken. */
const MISSED = 2
const BEYOND = 1

type Way = Matched & { readonly cost: number }
const bestOf = (ways: readonly Way[]): Way =>
  ways.toSorted((a, b) => a.unfit.length - b.unfit.length || a.cost - b.cost)[0]!

function matchElements(
  said: GameNumbers,
  shown: GameNumbers,
  known: PersonRewards,
  isOpen: (id: string) => boolean
): Matched {
  const had = hasOf(known, EVERY_ELEMENT)
  const asked = ELEMENTS.filter(({ number }) => said[number] !== null && shown[number] !== null)
  if (asked.length === 0) {
    return { bonuses: {}, fits: [], unfit: [] }
  }
  const ways = (isOpen(EVERY_ELEMENT) ? [had, !had] : [had]).map((every): Way => {
    const bonuses: Record<string, string | boolean> = {}
    const fits: MatchedNumber[] = []
    const unfit: MatchedNumber[] = []
    let cost = every === had ? 0 : BEYOND
    for (const { number, fixed, chosen, option } of asked) {
      const given =
        (hasOf(known, fixed) ? 10 : 0) + (gaveOf(known, chosen, option) ? 5 : 0) + (had ? 5 : 0)
      const amount = said[number]! - shown[number]! + given - (every ? 5 : 0)
      const [isFixed, isChosen] = [amount >= 10, amount % 10 === 5]
      const isPossible =
        [0, 5, 10, 15].includes(amount) &&
        (!isFixed || isOpen(fixed)) &&
        (!isChosen || isOpen(chosen))
      if (!isPossible) {
        unfit.push(number)
        continue
      }
      fits.push(number)
      cost += isFixed ? 0 : MISSED
      bonuses[fixed] = isFixed
      if (isChosen) {
        bonuses[chosen] = option
      } else if (gaveOf(known, chosen, option)) {
        bonuses[chosen] = false
      }
    }
    return {
      bonuses: {
        ...bonuses,
        ...(fits.length > 0 && answers(known, [[EVERY_ELEMENT, every]]))
      },
      fits,
      unfit,
      cost
    }
  })
  return bestOf(ways)
}

function matchSpirit(
  said: GameNumbers,
  shown: GameNumbers,
  known: PersonRewards,
  isOpen: (id: string) => boolean
): Matched {
  if (said.spirit === null || shown.spirit === null) {
    return { bonuses: {}, fits: [], unfit: [] }
  }
  const givesOf = (id: string): number => rewardOf(id).gives.spirit ?? 0
  const sumOf = (ids: readonly string[]): number => ids.reduce((sum, id) => sum + givesOf(id), 0)
  const open = SPIRITS.filter((id) => isOpen(id) || hasOf(known, id))
  const amount = said.spirit - shown.spirit + sumOf(open.filter((id) => hasOf(known, id)))
  const ways = Array.from({ length: 2 ** open.length }, (_, way) =>
    open.filter((_id, at) => way & (1 << at))
  )
    .filter((ids) => sumOf(ids) === amount)
    .map((ids): Way => ({
      bonuses: answers(
        known,
        open.map((id) => [id, ids.includes(id)])
      ),
      fits: ['spirit'],
      unfit: [],
      cost: open.reduce((cost, id) => {
        const isBeyond = rewardOf(id).level === null
        return cost + (isBeyond === ids.includes(id) ? (isBeyond ? BEYOND : MISSED) : 0)
      }, 0)
    }))
  return ways.length > 0 ? bestOf(ways) : { bonuses: {}, fits: [], unfit: ['spirit'] }
}

/** Resistances and Spirit only add up: what is missing says which bonuses they have, the likeliest way
 *  where there is more than one. `act` is how far they got. */
export function matchAdded(
  said: GameNumbers,
  shown: GameNumbers,
  known: PersonRewards,
  act: LevelingActId
): Matched {
  const isOpen = (id: string): boolean => rewardOf(id).act <= act
  const parts = [matchElements(said, shown, known, isOpen), matchSpirit(said, shown, known, isOpen)]
  return {
    bonuses: Object.assign({}, ...parts.map(({ bonuses }) => bonuses)),
    fits: parts.flatMap(({ fits }) => fits),
    unfit: parts.flatMap(({ unfit }) => unfit)
  }
}

/** Mana and energy shield grow with all the rest, so each way is one to measure: the one with the
 *  other choice of defence, with each other amount of mana. */
export function waysToMeasure(known: PersonRewards, act: LevelingActId): readonly FoundBonuses[] {
  const open = MANAS.filter((id) => rewardOf(id).act <= act || hasOf(known, id))
  const now = open.filter((id) => hasOf(known, id)).length
  const defence: FoundBonuses =
    rewardOf(DEFENCE).act <= act
      ? { [DEFENCE]: gaveOf(known, DEFENCE, 'one-defence') ? false : 'one-defence' }
      : {}
  const others = Array.from({ length: open.length + 1 }, (_, count) => count)
    .filter((count) => count !== now)
    // The likeliest first: the one of the campaign.
    .toSorted((a, b) => Math.abs(a - 1) - Math.abs(b - 1) || a - b)
    .map((count) =>
      answers(
        known,
        open.map((id, at) => [id, at < count])
      )
    )
  return (others.length > 0 ? others : [{}])
    .map((manas) => ({ ...manas, ...defence }))
    .filter((way) => Object.keys(way).length > 0)
}

/** What they confirmed by finding the same mana in the game. */
export const manaAsKnown = (known: PersonRewards): FoundBonuses =>
  Object.fromEntries(MANAS.filter((id) => hasOf(known, id)).map((id) => [id, true]))

/** The ones of a way that move this number. */
export const bonusesFor = (way: FoundBonuses, number: 'mana' | 'energyShield'): FoundBonuses =>
  Object.fromEntries(
    Object.entries(way).filter(([id]) => (id === DEFENCE) === (number === 'energyShield'))
  )

/** The bonuses they have, with those found instead of what was known. */
export function withBonuses(known: PersonRewards, found: FoundBonuses): PersonRewards {
  const nodes = new Set(Object.keys(found).map((id) => rewardOf(id).node))
  const taken = Object.entries(found).flatMap(([id, one]) =>
    one === false
      ? []
      : [
          {
            node: rewardOf(id).node!,
            effectId: one === true ? null : CHOICES[`${id}/${one}`]!.effectId
          }
        ]
  )
  return { ...known, has: [...known.has.filter(({ node }) => !nodes.has(node)), ...taken] }
}

/** Of the character from now on, as if they had marked each one. */
export function withMatched(marks: LevelingMarks, { bonuses, fits }: Matched): LevelingMarks {
  const ids = Object.keys(bonuses)
  const own = ids.reduce((now, id) => withoutYesOf(now, bonusStep(id)), marks)
  const steps = { ...own.steps }
  const options = { ...own.options }
  for (const id of ids) {
    const found = bonuses[id]!
    const step = bonusStep(id)
    if (rewardOf(id).options.length === 0) {
      steps[step] = found === true
    } else if (typeof found === 'string') {
      steps[step] = true
      options[step] = found
    } else {
      // Which of the others they took, or none, the number does not tell.
      delete options[step]
    }
  }
  return {
    ...own,
    steps,
    options,
    matched: MATCHED_NUMBERS.filter((one) => fits.includes(one) || own.matched?.includes(one))
  }
}
