/** Reading, piece by piece, what one window sends to another: nothing unknown goes through. */
export type Fields = Record<string, unknown>

export function fields(value: unknown, what: string): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Blocked by Path of Newbie: invalid ${what}`)
  }
  return value as Fields
}

/** What is cut says so. */
export const words = (value: unknown, limit: number): string =>
  typeof value !== 'string' ? '' : value.length > limit ? `${value.slice(0, limit - 1)}…` : value
export const wordsOrNull = (value: unknown, limit: number): string | null =>
  words(value, limit) || null
export const oneOf = <const T extends string>(all: readonly T[], value: unknown): T | null =>
  all.find((entry) => entry === value) ?? null
export const wholeOrNull = (value: unknown, most: number): number | null =>
  Number.isInteger(value) && Math.abs(Number(value)) <= most ? Number(value) : null

/** Whatever does not fit is left out, and never more than `most`. */
export const listOf = <T>(
  value: unknown,
  most: number,
  read: (one: unknown) => T | null
): readonly T[] =>
  Array.isArray(value)
    ? value
        .slice(0, most)
        .map(read)
        .filter((one) => one !== null)
    : []

export const orNull = <T>(raw: unknown, read: (raw: unknown) => T | null): T | null =>
  raw === null || raw === undefined ? null : read(raw)
