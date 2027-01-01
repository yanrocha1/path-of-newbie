/** The site's names of a line of an item, by what the line says without its numbers. */
export type TradeStats = ReadonlyMap<string, readonly string[]>

const ENTRY = /\["id"\] = "([^"|]+)",\s*\["text"\] = "((?:[^"\\]|\\.)*)"/g
/** For the site a line is "explicit" however it was made, and has a second name when it was crafted,
 *  fractured or desecrated. Asked by both names, one line would count as two. */
const KIND = 'explicit'
/** Of a relic, whose lines have the same words as others and count only inside a trial. */
const RELIC_KIND = 'sanctum'
export const relicShape = (shape: string): string => `${shape} (relic)`
/** The name of a line that can no longer change, for when that is what is looked for. */
export const fracturedShape = (shape: string): string => `${shape} (fractured)`
/** What the base gives has a name of its own, and only the search by lines asks for it. */
const implicitShape = (shape: string): string => `${shape} (implicit)`
const IMPLICIT = / \(implicit\)$/
const ofBases = new WeakMap<TradeStats, TradeStats>()
/** The names of what a base gives, by what the line says. */
export function implicitNames(stats: TradeStats): TradeStats {
  let names = ofBases.get(stats)
  if (!names) {
    names = new Map(
      [...stats].flatMap(([shape, ids]) =>
        IMPLICIT.test(shape) ? [[shape.replace(IMPLICIT, ''), ids] as const] : []
      )
    )
    ofBases.set(stats, names)
  }
  return names
}
/** Which map a tablet changes, and how many more. */
const TABLET_KIND = 'implicit'
const TABLET_ENDS = ' # use remaining'
const OTHER_KINDS = ['fractured', 'crafted', 'desecrated']
const NUMBER = /[+-]?\d+(?:\.\d+)?(?:\(-?\d[^()]*\))?/g

/** The names to ask for one mod by: of each name of the site, "explicit" alone, or an item whose mod was
 *  crafted, fractured or desecrated would answer twice. */
export function namesToAsk(ids: readonly string[]): readonly string[] {
  const all = new Set(ids)
  return [...all].filter((id) => {
    const [kind, name] = id.split('.')
    return !OTHER_KINDS.includes(kind!) || !all.has(`${KIND}.${name}`)
  })
}

const plain = (text: string): string => text.replaceAll('+#', '#').toLowerCase()

/** "+55(50-59) to maximum Life" is "# to maximum life", and 55. */
export function readLine(line: string): {
  readonly shape: string
  readonly numbers: readonly number[]
} {
  const numbers: number[] = []
  const shape = line.replace(NUMBER, (said) => {
    numbers.push(Number.parseFloat(said))
    return '#'
  })
  return { shape: plain(shape), numbers }
}

/** The game writes "1 Charm Slot" and "2 Charm Slots", and "an additional" for one of what may be more. */
export const sameWords = (shape: string): string =>
  shape
    .replace(/(\p{L}{2})s(?!\p{L})/gu, '$1')
    .replace(/\b(?:an|one) additional\b/g, '# additional')

const byWords = new WeakMap<TradeStats, ReadonlyMap<string, string | null>>()
const WHOLE = / \(global\)$/
/** The site's name of a line that it writes for another number of them; null when it could be two. */
export function likeNameOnSite(shape: string, stats: TradeStats): string | null {
  let names = byWords.get(stats)
  if (!names) {
    const read = new Map<string, string | null>()
    for (const name of stats.keys()) {
      const words = sameWords(name.replace(WHOLE, ''))
      read.set(words, read.has(words) ? null : name)
    }
    byWords.set(stats, (names = read))
  }
  return names.get(sameWords(shape)) ?? null
}

/** The name of what a tablet does to a map, by the line the game writes. */
export const tabletShape = (line: string): string => `${plain(line).trim()}${TABLET_ENDS}`

/** The site tells two kinds of gold apart where the game writes only one. */
const GOLD = ' (gold piles)'

/** Reads the list of the site that comes with Path of Building, so the app never asks the site for it. */
export function readTradeStats(file: string): TradeStats {
  const read = (isWanted: (kind: string) => boolean): Map<string, string[]> => {
    const stats = new Map<string, string[]>()
    for (const [, id = '', text = ''] of file.matchAll(ENTRY)) {
      if (isWanted(id.split('.')[0]!)) {
        const shape = plain(text)
        stats.set(shape, [...(stats.get(shape) ?? []), id])
      }
    }
    return stats
  }
  const bases = [...read((kind) => kind === TABLET_KIND)].map(
    ([shape, ids]) => [shape.replaceAll(/\s+/g, ' '), ids] as const
  )
  const tablets = bases.filter(([shape]) => shape.endsWith(TABLET_ENDS))
  const own = read((kind) => kind === KIND)
  const gold = [...own]
    .filter(([shape]) => shape.endsWith(GOLD))
    .map(([shape, ids]) => [shape.slice(0, -GOLD.length), ids] as const)
  // The other names are only for the lines that have no other.
  const relics = [...read((kind) => kind === RELIC_KIND)].map(
    ([shape, ids]) => [relicShape(shape), ids] as const
  )
  const fractured = [...read((kind) => kind === 'fractured')].map(
    ([shape, ids]) => [fracturedShape(shape), ids] as const
  )
  return new Map([
    ...relics,
    ...fractured,
    ...bases.map(([shape, ids]) => [implicitShape(shape), ids] as const),
    ...tablets,
    ...read((kind) => OTHER_KINDS.includes(kind)),
    ...gold,
    ...own
  ])
}
