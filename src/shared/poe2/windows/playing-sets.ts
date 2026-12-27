import { fields, listOf, words } from './fields'

const NAME = 80

export type PlayingSets = { readonly one: readonly number[]; readonly two: readonly number[] }

/** In which set of weapons the next point goes; zero is every one. */
export type PlayingNextSet = {
  readonly set: 0 | 1 | 2
  /** What the same point of the levels puts in the other set. */
  readonly also?: { readonly name: string; readonly set: 1 | 2 }
  /** The other set already paid for it. */
  readonly isPaid?: true
}

export function readSets(raw: unknown, points: (raw: unknown) => readonly number[]): PlayingSets {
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
