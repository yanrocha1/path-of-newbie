import { namesToAsk, readLine, type TradeStats } from '../trade/trade-stats'
import type { TradeStatFilter } from '../trade/trade-link'
import { nameOnSite } from '../trade/value-search'
import type { ItemLines } from '../trade/copied-lines'

/** The site's words for each of its numbers, whatever kind of line it is. */
export type StatTexts = ReadonlyMap<string, string>

/** With the numbers that have a choice in them, as "explicit.stat_1|24". */
const ENTRY = /\["id"\] = "([^"]+)",\s*\["text"\] = "((?:[^"\\]|\\.)*)"/g
const LOCAL = / \(local\)$/i
const NUMBER = '([+-]?\\d+(?:\\.\\d+)?)'
/** The site has what is reduced as an increase below zero. */
const BELOW_ZERO = [
  [/\breduced\b/i, 'increased'],
  [/\bless\b/i, 'more']
] as const

export function readStatTexts(file: string): StatTexts {
  return new Map(
    [...file.matchAll(ENTRY)].map(([, id = '', text = '']) => [
      id,
      text.replaceAll('\\n', '\n').replaceAll('\\"', '"')
    ])
  )
}

const mean = (numbers: readonly number[]): number =>
  numbers.reduce((sum, one) => sum + one, 0) / numbers.length

/** The one number the site compares: of "Adds 5 to 10", what is between them. Undefined when the line is
 *  another one, and null when it has no number. */
export function valueIn(line: string, text: string): number | null | undefined {
  const plain = text.replace(LOCAL, '').replaceAll('+#', '#')
  const pattern = plain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('#', NUMBER)
  const read = (said: string): readonly string[] | null =>
    new RegExp(`^${pattern}$`, 'i').exec(said)?.slice(1) ?? null
  const found = read(line)
  if (found) {
    return found.length === 0 ? null : mean(found.map(Number))
  }
  for (const [below, above] of BELOW_ZERO) {
    const turned = below.test(line) ? read(line.replace(below, above)) : null
    if (turned && turned.length > 0) {
      return -mean(turned.map(Number))
    }
  }
  return undefined
}

export type AskedLine = {
  readonly line: string
  readonly min?: number
  readonly max?: number
}
export type ReadAskedLine =
  | { readonly line: string; readonly filters: readonly TradeStatFilter[] }
  /** Not one of the site's: these are the closest it has. */
  | { readonly line: string; readonly like: readonly string[] }

const MOST_LIKE = 4
const LEAST_LIKE = 0.3
const FROM = /\s*\((?:implicit|explicit|rune|enchant|crafted|fractured|desecrated)\)$/i
const SAYS_LITTLE = new Set(['to', 'of', 'the', 'a', 'with', 'and', 'local', 'your', 'you'])

const wordsOf = (text: string): ReadonlySet<string> =>
  new Set((text.toLowerCase().match(/[a-z]+/g) ?? []).filter((word) => !SAYS_LITTLE.has(word)))

function closest(line: string, kind: LinesOf, texts: StatTexts): readonly string[] {
  const from = kind === 'relic' ? /^sanctum\./ : /^(?:explicit|pseudo)\./
  const asked = wordsOf(line)
  const seen = new Map<string, number>()
  for (const [id, text] of texts) {
    if (from.test(id)) {
      const said = wordsOf(text)
      const common = [...asked].filter((word) => said.has(word)).length
      seen.set(text.replace(LOCAL, ''), (2 * common) / (asked.size + said.size || 1))
    }
  }
  return [...seen]
    .filter(([, near]) => near >= LEAST_LIKE)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, MOST_LIKE)
    .map(([text]) => text)
}

/** Whose lines have names of their own on the site. */
export type LinesOf = ItemLines['kind'] | 'relic' | 'logbook'

const oneLine = (text: string): string => text.replaceAll(/\s+/g, ' ').trim()

/** Not on the list for copied items: the site's own sums, as "+#% total Elemental Resistance", the lines
 *  with a choice in them, and those of a relic or of a logbook. */
function idsOf(
  shape: string,
  kind: LinesOf,
  stats: TradeStats,
  texts: StatTexts
): readonly string[] {
  const isRelic = kind === 'relic'
  const found =
    kind === 'relic' ? null : nameOnSite(shape, { kind: kind === 'logbook' ? null : kind }, stats)
  if (found !== null) {
    return namesToAsk(stats.get(found) ?? [])
  }
  const isWanted = (id: string): boolean =>
    isRelic
      ? id.startsWith('sanctum.')
      : id.startsWith('pseudo.') ||
        (id.startsWith('explicit.') && id.includes('|')) ||
        (kind === 'logbook' && id.startsWith('implicit.'))
  const said = oneLine(shape)
  return [...texts]
    .filter(([id, text]) => {
      const own = isWanted(id) ? oneLine(readLine(text).shape) : ''
      // The site writes all that a timeless jewel says as one line.
      return own === said || (id.includes('|') && own.startsWith(`${said} `))
    })
    .map(([id]) => id)
    .slice(0, 1)
}

/** A line as the game writes it, with its numbers or with # in their place. A number written in it is the
 *  least that is wanted, unless the least or the most was said apart. */
export function readAskedLine(
  { line, min, max }: AskedLine,
  kind: LinesOf,
  stats: TradeStats,
  texts: StatTexts
): ReadAskedLine {
  const written = line.trim().replace(/\.$/, '').replace(FROM, '')
  /** "-#%" is of the line of "+#%", below zero. */
  const isMinus = written.includes('-#')
  const said = written.replaceAll('-#', '#')
  // The site writes some numbers itself, as in "for 1 second".
  const whole = said.replaceAll('+#', '#').toLowerCase()
  const isWhole = nameOnSite(whole, { kind: null }, stats) !== null
  const { shape, numbers } = isWhole ? { shape: whole, numbers: [] } : readLine(said)
  const least = min ?? (max === undefined && numbers.length > 0 ? mean(numbers) : undefined)
  const own = idsOf(shape, kind, stats, texts)
  const above = own.length > 0 ? shape : shape.replace(/\breduced\b/, 'increased')
  const isBelow = above !== shape || isMinus
  const ids = above !== shape ? idsOf(above, kind, stats, texts) : own
  if (ids.length === 0) {
    return { line, like: closest(said, kind, texts) }
  }
  // "At least 10% reduced" is "at most -10% increased".
  const [low, high] = isBelow
    ? [max === undefined ? undefined : -max, least === undefined ? undefined : -least]
    : [least, max]
  const value = {
    ...(low !== undefined && { min: low }),
    ...(high !== undefined && { max: high })
  }
  return {
    line,
    filters: ids.map((id) => (Object.keys(value).length > 0 ? { id, value } : { id }))
  }
}
