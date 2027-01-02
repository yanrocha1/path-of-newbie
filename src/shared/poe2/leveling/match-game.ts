import type { Poe2Attributes, Poe2CalculatedStats } from '../engine'
import {
  bonusStep,
  MATCHED_NUMBERS,
  withoutYesOf,
  type LevelingMarks,
  type MatchedNumber
} from './leveling-saved'
import type { LevelingActId } from './leveling-types'
import {
  decide,
  gaveOf,
  hasOf,
  isQuestion,
  rewardOf,
  someOf,
  type FoundBonuses,
  type MatchQuestion,
  type SaidBonuses,
  type Way
} from './match-ways'
import { CHOICES, type PersonRewards } from './person-rewards'

export type { FoundBonuses, MatchOption, MatchQuestion, SaidBonuses } from './match-ways'
export type Matched = Way

/** What the game shows on the panel of the character: the resistances without their cap. */
export type GameNumbers = Readonly<Record<MatchedNumber, number | null>>
export type SaidNumber = MatchedNumber | keyof Poe2Attributes
/** Null is one they do not know: it is left out. */
export type SaidGame = Readonly<Record<SaidNumber, number | null>>
export const ATTRIBUTE_NUMBERS = ['str', 'dex', 'int'] as const satisfies readonly SaidNumber[]
export const SAID_NUMBERS = [...ATTRIBUTE_NUMBERS, ...MATCHED_NUMBERS] as const

export type MatchRequest = {
  readonly said: SaidGame
  /** What the app showed beside it: with other numbers by now, nothing is worked out. */
  readonly from: SaidGame
  /** The answers to what was asked. */
  readonly picks: readonly string[]
}

/** What the main process answers: `false` when nothing was kept. */
export type MatchAnswer =
  | false
  | { readonly is: 'moved'; readonly now: SaidGame }
  | { readonly is: 'ask'; readonly question: MatchQuestion }
  | {
      readonly is: 'matched'
      readonly unfit: readonly SaidNumber[]
      /** They typed the cap of a resistance that is over it: it says nothing. */
      readonly capped: readonly MatchedNumber[]
      /** What the app shows from now on. */
      readonly now: SaidGame
    }

/** As the panel of the game writes them: the resistances before their cap. */
export function gameNumbersOf({ resources, resistances }: Poe2CalculatedStats): GameNumbers {
  const whole = (value: number | null, overCap: number | null = 0): number | null =>
    value === null ? null : Math.round(value + (overCap ?? 0))
  return {
    fire: whole(resistances.fire.value, resistances.fire.overCap),
    cold: whole(resistances.cold.value, resistances.cold.overCap),
    lightning: whole(resistances.lightning.value, resistances.lightning.overCap),
    spirit: whole(resources.spirit),
    mana: whole(resources.mana),
    energyShield: whole(resources.energyShield)
  }
}
export function shownGame(stats: Poe2CalculatedStats): SaidGame {
  const { str, dex, int } = stats.attributes
  const whole = (value: number | null): number | null => value && Math.round(value)
  return { str: whole(str), dex: whole(dex), int: whole(int), ...gameNumbersOf(stats) }
}

const ELEMENTS = [
  { number: 'fire', fixed: 'a3-fogo', chosen: 'a4-tat-fogo', option: 'fire' },
  { number: 'cold', fixed: 'a1-frio', chosen: 'a4-tat-frio', option: 'cold' },
  { number: 'lightning', fixed: 'a2-raio', chosen: 'a4-tat-raio', option: 'lightning' }
] as const
const EVERY_ELEMENT = 'fim-res'
const SPIRITS = ['a1-spirit', 'a3-spirit', 'a5-spirit', 'fim-spirit'] as const
const MANAS = ['a4-mana', 'fim-vida'] as const
const DEFENCE = 'a4-licao'

/** The resistances over their cap of which they typed the cap. */
export const cappedIn = (
  said: SaidGame,
  { resistances }: Poe2CalculatedStats
): readonly MatchedNumber[] =>
  ELEMENTS.map(({ number }) => number).filter((number) => {
    const { value, overCap } = resistances[number]
    return value !== null && (overCap ?? 0) > 0 && said[number] === Math.round(value)
  })

/** One of after the campaign that they never had is not said again: it is still to come. */
const answers = (
  known: PersonRewards,
  all: readonly (readonly [string, string | boolean])[]
): FoundBonuses =>
  Object.fromEntries(
    all.filter(([id, found]) => found !== false || rewardOf(id).level !== null || hasOf(known, id))
  )

const NOTHING: Way = { bonuses: {}, fits: [], unfit: [] }

function elementWays(
  said: GameNumbers,
  shown: GameNumbers,
  known: PersonRewards,
  isOpen: (id: string) => boolean
): readonly Way[] {
  const had = hasOf(known, EVERY_ELEMENT)
  const asked = ELEMENTS.filter(({ number }) => said[number] !== null && shown[number] !== null)
  return (isOpen(EVERY_ELEMENT) ? [had, !had] : [had]).flatMap((every) => {
    const each = asked.flatMap(({ number, fixed, chosen, option }) => {
      const given =
        (hasOf(known, fixed) ? 10 : 0) + (gaveOf(known, chosen, option) ? 5 : 0) + (had ? 5 : 0)
      const amount = said[number]! - shown[number]! + given - (every ? 5 : 0)
      const [isFixed, isChosen] = [amount >= 10, amount % 10 === 5]
      const isPossible =
        [0, 5, 10, 15].includes(amount) &&
        (!isFixed || isOpen(fixed)) &&
        (!isChosen || isOpen(chosen))
      const bonuses: FoundBonuses = {
        [fixed]: isFixed,
        ...(isChosen ? { [chosen]: option } : gaveOf(known, chosen, option) && { [chosen]: false })
      }
      return isPossible ? [{ number, bonuses }] : []
    })
    // One that fits only against what they marked may also be left as it is.
    return someOf(each).map((some): Way => {
      const fits = some.map(({ number }) => number)
      return {
        bonuses: {
          ...Object.assign({}, ...some.map(({ bonuses }) => bonuses)),
          ...(fits.length > 0 && answers(known, [[EVERY_ELEMENT, every]]))
        },
        fits,
        unfit: asked.map(({ number }) => number).filter((number) => !fits.includes(number))
      }
    })
  })
}

function spiritWays(
  said: GameNumbers,
  shown: GameNumbers,
  known: PersonRewards,
  isOpen: (id: string) => boolean
): readonly Way[] {
  if (said.spirit === null || shown.spirit === null) {
    return [NOTHING]
  }
  const sumOf = (ids: readonly string[]): number =>
    ids.reduce((sum, id) => sum + (rewardOf(id).gives.spirit ?? 0), 0)
  const open = SPIRITS.filter((id) => isOpen(id) || hasOf(known, id))
  const amount = said.spirit - shown.spirit + sumOf(open.filter((id) => hasOf(known, id)))
  return [
    { ...NOTHING, unfit: ['spirit'] },
    ...someOf(open)
      .filter((ids) => sumOf(ids) === amount)
      .map((ids): Way => ({
        bonuses: answers(
          known,
          open.map((id) => [id, ids.includes(id)])
        ),
        fits: ['spirit'],
        unfit: []
      }))
  ]
}

/** Who they are for the bonuses, and what they answered. `act` is how far they got. */
export type MatchPerson = {
  readonly known: PersonRewards
  readonly act: LevelingActId
  readonly said: SaidBonuses
  readonly picks: readonly string[]
}

const joined = (ways: readonly Way[]): Way => ({
  bonuses: Object.assign({}, ...ways.map(({ bonuses }) => bonuses)),
  fits: ways.flatMap(({ fits }) => fits),
  unfit: ways.flatMap(({ unfit }) => unfit)
})

/** Resistances and Spirit only add up: what is missing says which bonuses they have, or what to ask. */
export function matchAdded(
  said: GameNumbers,
  shown: GameNumbers,
  person: MatchPerson
): Way | MatchQuestion {
  const { known, act } = person
  const isOpen = (id: string): boolean => rewardOf(id).act <= act
  const parts = [
    decide('elements', elementWays(said, shown, known, isOpen), person),
    decide('spirit', spiritWays(said, shown, known, isOpen), person)
  ]
  return parts.find(isQuestion) ?? joined(parts as readonly Way[])
}

const openManas = ({ known, act }: MatchPerson): readonly string[] =>
  MANAS.filter((id) => rewardOf(id).act <= act || hasOf(known, id))
const countOf = (way: FoundBonuses): number => MANAS.filter((id) => way[id] === true).length

/** Mana and energy shield grow with all the rest, so each way is one to measure: the one with the
 *  other choice of defence, with each other amount of mana. */
export function waysToMeasure(person: MatchPerson): readonly FoundBonuses[] {
  const { known, act } = person
  const open = openManas(person)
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

/** Measured with `way`, this number is the one of the game: which bonuses that means. */
export function matchMeasured(
  number: 'mana' | 'energyShield',
  way: FoundBonuses,
  person: MatchPerson
): Way | MatchQuestion {
  const open = openManas(person)
  const fits = [number]
  const ways =
    number === 'energyShield'
      ? [{ [DEFENCE]: way[DEFENCE]! }]
      : // Each of them gives the same.
        someOf(open)
          .filter((ids) => ids.length === countOf(way))
          .map((ids) =>
            answers(
              person.known,
              open.map((id) => [id, ids.includes(id)])
            )
          )
  return decide(
    number,
    [{ ...NOTHING, unfit: fits }, ...ways.map((bonuses) => ({ bonuses, fits, unfit: [] }))],
    person
  )
}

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

/** Another bonus than those counted so far, and not only one confirmed. */
export const changesBonuses = (known: PersonRewards, found: FoundBonuses): boolean => {
  const keyOf = ({ has }: PersonRewards): string =>
    JSON.stringify(has.map(({ node, effectId }) => `${node}/${effectId}`).toSorted())
  return keyOf(withBonuses(known, found)) !== keyOf(known)
}

/** When the numbers were read in the game, and at which level. */
export type MatchedAt = NonNullable<LevelingMarks['matchedAt']>

/** Of the character from now on, and known to come from matching: what they mark by hand weighs more. */
export function withMatched(
  marks: LevelingMarks,
  { bonuses, fits }: Way,
  matchedAt: MatchedAt
): LevelingMarks {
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
  const isHand = (id: string): boolean => {
    const step = bonusStep(id)
    return (
      marks.steps[step] !== undefined &&
      !marks.byMatch?.includes(step) &&
      marks.steps[step] === steps[step] &&
      marks.options[step] === options[step]
    )
  }
  const found = ids.filter((id) => !isHand(id)).map(bonusStep)
  return {
    ...own,
    steps,
    options,
    byMatch: [...new Set([...(own.byMatch ?? []), ...found])],
    matched: MATCHED_NUMBERS.filter((one) => fits.includes(one) || own.matched?.includes(one)),
    matchedAt
  }
}

/** What these marks say of each bonus, and who said it. */
export function saidBonuses({ steps, options, byMatch = [] }: LevelingMarks): SaidBonuses {
  const prefix = bonusStep('')
  const all = Object.entries(steps)
    .filter(([step]) => step.startsWith(prefix))
    .map(([step, has]) => [step, has && (options[step] ?? true)] as const)
  const of = (isMatch: boolean): FoundBonuses =>
    Object.fromEntries(
      all
        .filter(([step]) => byMatch.includes(step) === isMatch)
        .map(([step, one]) => [step.slice(prefix.length), one])
    )
  return { byHand: of(false), byMatch: of(true) }
}
