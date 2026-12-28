import type { AtlasText } from './atlas-types'

// How the Atlas file is read: each piece is copied out only after it passed.

const TEXT_LENGTH = 600
const FARTHEST = 1_000_000
/** Rounding leaves up to about 1e-17 where a zero was meant; less than this is a damaged number. */
const NEAREST = 1e-30
export const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/
export const LOG_ID = /^[A-Za-z]\w{0,79}$/
export const LANGUAGE = /^[a-z]{2}(-[A-Z]{2})?$/
/** Markup, a script address or a template: a game text has none of them. */
const CODE = /<\/?[a-z!][^<]*>|\b(javascript|vbscript|data):\S|\$\{|\{\{/i

export class Refused extends Error {}

export function refuse(where: string, why: string): never {
  throw new Refused(`${where}: ${why}`)
}

export type Fields = Readonly<Record<string, unknown>>

/** An unknown name is refused: a misspelled one would only hide what it says. */
export function fields(value: unknown, where: string, names: readonly string[]): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return refuse(where, 'must be an object')
  }
  const extra = Object.keys(value).find((name) => !names.includes(name))
  return extra === undefined
    ? Object.fromEntries(Object.entries(value))
    : refuse(where, `unknown field ${JSON.stringify(extra.slice(0, 40))}`)
}

export function list<T>(
  value: unknown,
  where: string,
  most: number,
  read: (item: unknown, where: string) => T
): readonly T[] {
  if (!Array.isArray(value)) {
    return refuse(where, 'must be a list')
  }
  if (value.length > most) {
    return refuse(where, `has ${value.length} items, the most is ${most}`)
  }
  return value.map((item, index) => read(item, `${where}[${index}]`))
}

export const listOrNone: typeof list = (value, where, most, read) =>
  value === undefined ? [] : list(value, where, most, read)

export function whole(value: unknown, where: string, least: number, most: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= least && value <= most
    ? value
    : refuse(where, `must be a whole number from ${least} to ${most}`)
}

export function place(value: unknown, where: string): number {
  if (typeof value !== 'number' || Math.abs(value) > FARTHEST) {
    return refuse(where, `must be a number from -${FARTHEST} to ${FARTHEST}`)
  }
  return value === 0 || Math.abs(value) >= NEAREST
    ? value
    : refuse(where, 'is too close to 0 to be a place: write 0')
}

export const pointId = (value: unknown, where: string): number =>
  whole(value, where, 0, Number.MAX_SAFE_INTEGER)

export function oneOf<T extends string | true>(
  value: unknown,
  where: string,
  known: readonly T[]
): T {
  return known.find((one) => one === value) ?? refuse(where, `must be one of ${known.join(', ')}`)
}

export function matching(value: unknown, where: string, shape: RegExp): string {
  return typeof value === 'string' && shape.test(value)
    ? value
    : refuse(where, `must match ${shape.source}`)
}

export function words(value: unknown, where: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    return refuse(where, 'must be a text that is not empty')
  }
  if (value.length > TEXT_LENGTH) {
    return refuse(where, `has ${value.length} letters, the most is ${TEXT_LENGTH}`)
  }
  // Line breaks too: each effect is its own text.
  if (/[\p{C}\p{Zl}\p{Zp}]/u.test(value) || CODE.test(value)) {
    return refuse(where, 'has code or control characters')
  }
  return value.trim()
}

export function text(value: unknown, where: string): AtlasText {
  if (typeof value === 'string') {
    return { text: words(value, where) }
  }
  const { text: said, neutral, safe } = fields(value, where, ['text', 'neutral', 'safe'])
  const read = { text: words(said, `${where}.text`) }
  if (safe !== undefined && typeof safe !== 'boolean') {
    return refuse(`${where}.safe`, 'must be true or false')
  }
  if (safe === true) {
    return { ...read, safe }
  }
  return neutral === undefined ? read : { ...read, neutral: words(neutral, `${where}.neutral`) }
}

/** Leaves out what the file does not have. */
export function maybe<K extends string, T>(
  from: Fields,
  name: K,
  where: string,
  read: (value: unknown, where: string) => T
): Partial<Record<K, T>> {
  const found: Partial<Record<K, T>> = {}
  if (from[name] !== undefined) {
    found[name] = read(from[name], `${where}.${name}`)
  }
  return found
}

export function noTwins<T>(
  items: readonly T[],
  where: string,
  key: (item: T) => unknown
): readonly T[] {
  const seen = new Set<unknown>()
  for (const item of items) {
    if (seen.has(key(item))) {
      return refuse(where, `${String(key(item))} is there twice`)
    }
    seen.add(key(item))
  }
  return items
}
