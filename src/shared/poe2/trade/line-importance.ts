import facts from './line-importance.json'
import { WEIGHT_RULES } from './line-importance-rules'
import { OF_MAPS, type LinePiece, type WeightRule } from './line-importance-scale'

export type { LinePiece }

export type LineToWeigh = {
  /** As `readLine` gives it, with or without the ending the site adds, such as "(local)". */
  readonly shape: string
  /** Null when the app does not know the piece. */
  readonly kind: LinePiece | null
  /** The mean of its numbers; zero or null for a line without any. */
  readonly value: number | null
  /** The one the game writes: 1 is the best. It only serves when the value is not known: the best of a
   *  poor line pays nothing. */
  readonly tier?: number | null
  readonly isFractured?: boolean
}

export type LineImportance = {
  /** In the scale of `line-worth.ts`: from 0 to a little over 6. */
  readonly worth: number
  /** Rare, of a special set, or not known: never to be let go from a search. */
  readonly isSpecial: boolean
  readonly isKnown: boolean
  /** Whether it moves the price by itself, only beside other lines, or never. */
  readonly pays: 'alone' | 'beside' | 'never'
  /** Nobody looks for it beside a line that pays, however good it came: `little` only beside one that pays well. */
  readonly weak?: 'nothing' | 'little'
}

type Range = readonly [low: number, high: number]
type Place = Omit<Written, 'tiers'> & { readonly tiers: readonly Range[] }
type Written = {
  /** The kinds of piece, with a space between them; "*" when nothing says on which it comes. */
  readonly on: string
  readonly group: string
  readonly set?: string
  /** The best first: "23-25 20-22". */
  readonly tiers: string
}
const rangeOf = (written: string): Range[] => {
  const [low, high] = written.split('-').map(Number)
  return low === undefined || high === undefined ? [] : [[low, high]]
}
/** From Path of Building, by `generate-line-importance.mjs`. */
const LINES: ReadonlyMap<string, readonly Place[]> = new Map(
  Object.entries(facts.lines as Readonly<Record<string, readonly Written[]>>).map(
    ([shape, places]) => [
      shape,
      places.map((place) => ({ ...place, tiers: place.tiers.split(' ').flatMap(rangeOf) }))
    ]
  )
)
const FROM_THE_SITE: ReadonlySet<string> = new Set(facts.ofMaps)
const OF_TRIALS: ReadonlySet<string> = new Set(facts.ofRelics)
const UNWORN: ReadonlySet<LinePiece> = new Set<LinePiece>([
  ...OF_MAPS,
  'relic',
  'lifeFlask',
  'manaFlask',
  'charm'
])

/** At least as much as levels of all skills, the most of a common line. */
const UNKNOWN_WORTH = 6
/** Of a special set, and nothing says that it pays little. */
const OF_A_SET = 4.5
const SPECIAL_SETS: ReadonlySet<string | undefined> = new Set([
  'blood',
  'abyss',
  'breach',
  'rune',
  'converted',
  'alloy'
])
/** One of a set that weighs less than this is a common line under another name. */
const RARE_FROM = 3
/** However low it came, one that is rare is still the reason to buy the piece. */
const LEAST_OF_RARE = 0.75
/** It can never be lost, so whoever makes pieces starts from it. */
const FRACTURED = 1.1
const ALONE_FROM = 4.5
const BESIDE_FROM = 1
/** Attributes, regeneration, thresholds and the like; then mana and what helps only some. */
const NOTHING_TO = 1
const LITTLE_TO = 1.5

const ANYWHERE = '*'
const ENDING = /\s\((?:local|relic|gold piles)\)$/
/** The game writes a name where the data has a number. */
const LEGACY = /^legacy of .+$/
const plainShape = (shape: string): string =>
  shape
    .trim()
    .toLowerCase()
    .replaceAll('+#', '#')
    .replace(ENDING, '')
    .replace(LEGACY, 'legacy of #')

const placesOn = (places: readonly Place[], kind: LinePiece | null): readonly Place[] =>
  kind === null
    ? places
    : places.filter(({ on }) => on === ANYWHERE || on.split(' ').includes(kind))

const ruleOf = (shape: string, kind: LinePiece | null): WeightRule | undefined =>
  kind === null
    ? // The most that it is worth on any piece.
      WEIGHT_RULES.filter(
        ({ line, on }) => line.test(shape) && !on?.every((one) => UNWORN.has(one))
      )
        .toSorted((a, b) => b.weight - a.weight)
        .at(0)
    : WEIGHT_RULES.find(
        ({ on, line }) => (on ? on.includes(kind) : !UNWORN.has(kind)) && line.test(shape)
      )

/** From one tier to the best of them, how much of the best this is. */
function shareOf(
  value: number,
  tier: number | null,
  tiers: readonly Range[],
  top: number | undefined
): number {
  const best = Math.min(top ?? Infinity, ...(tiers[0] ? [tiers[0][1]] : []))
  if (value > 0) {
    return best === Infinity || value >= (tiers[0]?.[0] ?? Infinity) ? 1 : Math.min(1, value / best)
  }
  return tier !== null && tiers.length > 0 ? Math.max(1, tiers.length - tier + 1) / tiers.length : 1
}

const isOrdinary = ({ set }: Place): boolean => set === undefined || set === 'essence'

/** The ladder with the highest numbers, of those a drop may have on this piece when there is one. */
function tiersOf(places: readonly Place[]): readonly Range[] {
  const here = places.filter(({ on }) => on !== ANYWHERE)
  const ordinary = here.filter(isOrdinary)
  return (ordinary.length > 0 ? ordinary : here.length > 0 ? here : places)
    .map(({ tiers }) => tiers)
    .reduce((most, one) => ((one[0]?.[1] ?? 0) > (most[0]?.[1] ?? 0) ? one : most), [])
}

/** What the best step of a line gives on a piece, whatever the copy says of it; null when it is not known. */
export function bestStep(said: string, kind: LinePiece | null): Range | null {
  const places = kind === null ? [] : placesOn(LINES.get(plainShape(said)) ?? [], kind)
  return tiersOf(places)[0] ?? null
}

const paysOf = (weight: number): LineImportance['pays'] =>
  weight >= ALONE_FROM ? 'alone' : weight >= BESIDE_FROM ? 'beside' : 'never'

const isInFacts = (shape: string, kind: LinePiece | null): boolean =>
  kind === 'relic'
    ? OF_TRIALS.has(shape)
    : kind !== null && OF_MAPS.includes(kind)
      ? FROM_THE_SITE.has(shape)
      : LINES.has(shape)

/** How much a line makes the price of a piece. What is not known weighs the most: too little is the worst
 *  mistake, since the item would be sold for less. */
export function lineImportance({
  shape: said,
  kind,
  value,
  tier = null,
  isFractured = false
}: LineToWeigh): LineImportance {
  const shape = plainShape(said)
  if (!isInFacts(shape, kind)) {
    return { worth: UNKNOWN_WORTH, isSpecial: true, isKnown: false, pays: 'alone' }
  }
  const places = placesOn(LINES.get(shape) ?? [], kind)
  const rule = ruleOf(shape, kind)
  const weight = rule?.weight ?? OF_A_SET
  const isOfSet = places.some(({ set }) => SPECIAL_SETS.has(set)) && !places.some(isOrdinary)
  const isSpecial = rule === undefined || (isOfSet && weight >= RARE_FROM)
  const share = shareOf(Math.abs(value ?? 0), tier, tiersOf(places), rule?.top)
  const worth = weight * (isSpecial ? Math.max(LEAST_OF_RARE, share) : share)
  return {
    worth: isFractured && weight >= RARE_FROM ? worth * FRACTURED : worth,
    isSpecial,
    isKnown: true,
    pays: paysOf(weight),
    ...(!isSpecial && weight <= LITTLE_TO && { weak: weight <= NOTHING_TO ? 'nothing' : 'little' })
  }
}
