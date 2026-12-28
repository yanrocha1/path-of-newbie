import { fields, listOf, oneOf, wholeOrNull, words } from './fields'

const NAME = 80

export type PlayingSets = { readonly one: readonly number[]; readonly two: readonly number[] }

/** How one set of weapons is, for its name under the tree and for what stops it. */
export type PlayingSetNow = {
  readonly has: number
  readonly of: number
  /** How many more points it takes, and how many this stage still asks for in it. */
  readonly open: number
  readonly missing: number
  /** The person read `open` in the game: `unsure` once points changed since. */
  readonly said?: 'sure' | 'unsure'
  /** The largest number their level lets them read in the game. */
  readonly most?: number
  /** It seems to have no place for the rest: their number has to be asked before anything is said. */
  readonly check?: true
  /** The app lost the count of both sets: it needs the number of each. */
  readonly lost?: true
  /** How many have to come out for the rest to fit. */
  readonly free?: number
  /** Which ones, in order. Missing while no order can be trusted. */
  readonly back?: readonly number[]
  /** How many points of `back` are put again later. */
  readonly returning?: number
  /** Of `free`, those the app cannot tell which are. */
  readonly unnamed?: number
  /** The game has so many more in it than the app supposed, or fewer when below zero. */
  readonly off?: number
  /** What it takes right away without giving anything back nor a new point. */
  readonly paid?: number
}
export type PlayingSetsNow = readonly [one: PlayingSetNow, two: PlayingSetNow]

const MOST_IN_SET = 400
const whole = (raw: unknown): number => Math.max(0, wholeOrNull(raw, MOST_IN_SET) ?? 0)

function readSetNow(raw: unknown, points: (raw: unknown) => readonly number[]): PlayingSetNow {
  const from = fields(raw, 'set')
  const said = oneOf(['sure', 'unsure'], from.said)
  return {
    has: whole(from.has),
    of: whole(from.of),
    open: whole(from.open),
    missing: whole(from.missing),
    ...(said && { said }),
    ...(from.most !== undefined && { most: whole(from.most) }),
    ...(from.check === true && { check: true }),
    ...(from.lost === true && { lost: true }),
    ...(from.free !== undefined && { free: whole(from.free) }),
    ...(from.returning !== undefined && { returning: whole(from.returning) }),
    ...(from.back !== undefined && { back: points(from.back) }),
    ...(from.unnamed !== undefined && { unnamed: whole(from.unnamed) }),
    ...(from.off !== undefined && { off: wholeOrNull(from.off, MOST_IN_SET) ?? 0 }),
    ...(from.paid !== undefined && { paid: whole(from.paid) })
  }
}

function readSetsNow(raw: unknown, points: (raw: unknown) => readonly number[]): PlayingSetsNow {
  const [one, two] = Array.isArray(raw) ? raw : []
  return [readSetNow(one, points), readSetNow(two, points)]
}

/** What a build with points of one set says more of the tree; nothing of any other. */
export type PlayingTreeSets = {
  /** Which points are of each set. One may be in both. */
  readonly sets?: PlayingSets
  /** Missing while nobody told which points the person has. */
  readonly setsNow?: PlayingSetsNow
}

export const readTreeSets = (
  { sets, setsNow }: Readonly<Record<string, unknown>>,
  points: (raw: unknown) => readonly number[]
): PlayingTreeSets => ({
  ...(sets !== undefined && { sets: readSets(sets, points) }),
  ...(setsNow !== undefined && { setsNow: readSetsNow(setsNow, points) })
})

/** In which set of weapons the next point goes; zero is every one. */
export type PlayingNextSet = {
  readonly set: 0 | 1 | 2
  /** What the same point of the levels puts in the other set. */
  readonly also?: { readonly name: string; readonly set: 1 | 2 }
  /** The other set already paid for it. */
  readonly isPaid?: true
}

function readSets(raw: unknown, points: (raw: unknown) => readonly number[]): PlayingSets {
  const from = fields(raw, 'sets')
  return { one: points(from.one), two: points(from.two) }
}

function readNextSet(raw: unknown): PlayingNextSet {
  const from = fields(raw, 'set')
  const other = from.also === undefined || from.also === null ? null : fields(from.also, 'other')
  const also = other && {
    name: words(other.name, NAME),
    set: oneSet(other.set) === 2 ? (2 as const) : (1 as const)
  }
  return {
    set: oneSet(from.set),
    ...(also && { also }),
    ...(from.isPaid === true && { isPaid: true })
  }
}
const oneSet = (raw: unknown): 0 | 1 | 2 => (raw === 1 || raw === 2 ? raw : 0)

export type PlayingNext = {
  readonly name: string
  readonly stats: readonly string[]
  /** Only in a build with points of one set of weapons. */
  readonly sets?: PlayingNextSet
}

export function readNext(raw: unknown): PlayingNext {
  const next = fields(raw, 'point')
  return {
    name: words(next.name, NAME),
    stats: listOf(next.stats, 12, (one) => words(one, 200)),
    ...(next.sets !== undefined && { sets: readNextSet(next.sets) })
  }
}
