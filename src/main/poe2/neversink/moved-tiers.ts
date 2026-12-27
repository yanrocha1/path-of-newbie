import type { BaseList } from '../session-help/base-list'
import { blocksOf, isHiding, parts, raritiesIn } from '../session-help/filter-family'

// What went up or down from one version to the next, read from the two files themselves.

export const TIER_KINDS = ['currency', 'runes', 'bases', 'gems', 'uniques', 'other'] as const
export type TierKind = (typeof TIER_KINDS)[number]
export type Moved = {
  readonly kind: TierKind
  readonly name: string
  readonly to: 'up' | 'down' | 'new'
  /** By the author's own word for each tier; `hidden` when it is not seen. */
  readonly from: string | null
  readonly now: string
}

type Seat = {
  readonly type: string
  readonly tier: string
  readonly hides: boolean
  /** How much the name calls for the eye. */
  readonly look: number
  /** How many more things are asked for than what it is. */
  readonly narrow: number
}
type Seats = {
  readonly of: ReadonlyMap<string, Seat>
  /** The tiers of each type, in the order of the file: the best come first. */
  readonly order: ReadonlyMap<string, readonly string[]>
}

const tagIn = (header: string, tag: string): string =>
  new RegExp(`\\$${tag}->([\\w>-]+)`).exec(header)?.[1] ?? ''

function lookOf(lines: readonly string[]): number {
  const value = (command: string): string | undefined =>
    lines.map((line) => new RegExp(`^\\s*${command}\\s+(\\d+)`).exec(line)?.[1]).find(Boolean)
  const has = (command: RegExp): number => Number(lines.some((line) => command.test(line)))
  const icon = value('MinimapIcon')
  return (
    Number(value('SetFontSize') ?? 32) +
    (icon === undefined ? 0 : (3 - Number(icon)) * 10) +
    has(/^\s*(?:Play|Custom)AlertSound/) * 10 +
    has(/^\s*PlayEffect/) * 5
  )
}

const PLAIN = new Set(['BaseType', 'Class', 'Rarity', 'Continue'])

function kindOf(
  name: string,
  type: string,
  classes: string,
  isUnique: boolean,
  bases: BaseList
): TierKind {
  if (isUnique) {
    return 'uniques'
  }
  if (/\bgems?\b/i.test(classes) || /gem/i.test(type)) {
    return 'gems'
  }
  if (/\brunes?\b|soul core/i.test(name) || /rune|socketable|augment/i.test(`${type} ${classes}`)) {
    return 'runes'
  }
  if (bases.has(name)) {
    return 'bases'
  }
  return /currency/i.test(`${type} ${classes}`) ? 'currency' : 'other'
}

function seatsIn(text: string, bases: BaseList): Seats {
  const of = new Map<string, Seat>()
  const order = new Map<string, string[]>()
  for (const block of blocksOf(text).slice(1)) {
    const said = block.says.map(parts)
    const names = said.find(({ command }) => command === 'BaseType')
    if (!names || !['', '=', '=='].includes(names.operator) || block.says.includes('Continue')) {
      continue
    }
    const header = block.lines[0] ?? ''
    const [type, tier] = [tagIn(header, 'type'), tagIn(header, 'tier')]
    const tiers = order.get(type) ?? []
    order.set(type, tiers.includes(tier) ? tiers : [...tiers, tier])
    const rarity = said.find(({ command }) => command === 'Rarity')
    const isUnique = rarity !== undefined && raritiesIn(rarity).join() === 'Unique'
    const classes = said
      .filter(({ command }) => command === 'Class')
      .flatMap(({ values }) => values)
      .join(' ')
    const seat: Seat = {
      type,
      tier,
      hides: isHiding(block),
      look: lookOf(block.lines),
      narrow: said.filter(({ command }) => !PLAIN.has(command)).length
    }
    for (const name of names.values) {
      const key = `${kindOf(name, type, classes, isUnique, bases)}|${name}`
      const before = of.get(key)
      // The one that says the least beside its name is the one about it.
      if (!before || seat.narrow < before.narrow) {
        of.set(key, seat)
      }
    }
  }
  return { of, order }
}

/** Above zero when it went up. */
function climb(was: Seat, is: Seat, orders: readonly Seats['order'][]): number {
  if (was.hides !== is.hides) {
    return was.hides ? 1 : -1
  }
  const isMarked = was.tier !== '' && is.tier !== ''
  if (isMarked && was.type === is.type && was.tier === is.tier) {
    return 0
  }
  if (isMarked && was.type === is.type) {
    for (const order of orders) {
      const tiers = order.get(is.type) ?? []
      const [from, to] = [tiers.indexOf(was.tier), tiers.indexOf(is.tier)]
      if (from !== -1 && to !== -1) {
        return from - to
      }
    }
  }
  // The author's marks do not say: what the eye sees does.
  return is.look - was.look
}

const nameOf = ({ hides, tier, look }: Seat): string => (hides ? 'hidden' : tier || `size ${look}`)

export function movedTiers(before: string, after: string, bases: BaseList): readonly Moved[] {
  const [was, is] = [seatsIn(before, bases), seatsIn(after, bases)]
  return [...is.of].flatMap(([key, seat]): Moved[] => {
    const [kind, name] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)]
    const old = was.of.get(key)
    const way = old ? climb(old, seat, [is.order, was.order]) : null
    return way === 0
      ? []
      : [
          {
            kind: kind as TierKind,
            name,
            to: way === null ? 'new' : way > 0 ? 'up' : 'down',
            from: old ? nameOf(old) : null,
            now: nameOf(seat)
          }
        ]
  })
}

const MOST_NAMES = 6
const WORDS: Readonly<Record<TierKind, string>> = {
  currency: 'Currency',
  runes: 'Runes',
  bases: 'Bases',
  gems: 'Gems',
  uniques: 'Uniques (by base)',
  other: 'Other'
}

/** A line for each kind that changed. */
export function movedLines(moved: readonly Moved[]): readonly string[] {
  return TIER_KINDS.flatMap((kind) => {
    const said = (['up', 'down', 'new'] as const).flatMap((to) => {
      const some = moved.filter((one) => one.kind === kind && one.to === to)
      const names = some
        .slice(0, MOST_NAMES)
        .map(({ name, from, now }) => `${name} (${from === null ? now : `${from} > ${now}`})`)
      const more = some.length > MOST_NAMES ? ` and ${some.length - MOST_NAMES} more` : ''
      return some.length > 0 ? [`${to}: ${names.join(', ')}${more}`] : []
    })
    return said.length > 0 ? [`${WORDS[kind]} ${said.join('; ')}.`] : []
  })
}
