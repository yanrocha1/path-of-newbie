import { keyOfImplicit, resistanceIn } from './ad-values'
import type { AdjustNumber, Line } from './adjust-lines'
import { LEAST } from './asked-groups'
import { askedOf } from './asked-lines'
import type { ItemLines } from './copied-lines'
import { isInDefences, isOnlyInDamage } from './line-worth'
import { withoutRange } from './not-compared'
import { implicitNames, readLine, type TradeStats } from './trade-stats'

/** A set-apart line is what somebody may want it for, and one that pays nothing goes first. */
const SPECIAL = 100
const WEAK = { nothing: -20, little: -10 } as const

const middleOf = (line: string): number => {
  const { numbers } = readLine(line)
  return numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
}

/** Each line of the item once, with what the site would be asked of it. */
export function linesFrom(
  own: readonly string[],
  item: ItemLines,
  stats: TradeStats,
  numbers: readonly Line[],
  isImplicit = false
): readonly Line[] {
  const { asked, compared, unsaid } = askedOf(own, item, stats, LEAST.usual.mod)
  const has = (number: AdjustNumber): boolean => numbers.some(({ key }) => key === number)
  const withinOf = (line: string): AdjustNumber | undefined => {
    const { shape } = readLine(line)
    const damage = numbers.find(({ key }) => key === 'pdps' || key === 'dps')
    return damage
      ? isOnlyInDamage(shape)
        ? damage.number
        : undefined
      : resistanceIn(line) > 0 && has('resistance')
        ? 'resistance'
        : isInDefences(shape)
          ? numbers.find(({ key }) => key === 'ar' || key === 'ev' || key === 'es')?.number
          : undefined
  }
  const known = asked.flatMap(({ filters, like, worth, weak, isSpecial }): readonly Line[] => {
    const [first] = filters
    const line = like?.says?.[0]
    if (!first || line === undefined) {
      return []
    }
    const { min, max } = first.value ?? {}
    const within = withinOf(line)
    const isPlain = first.value === undefined
    return [
      {
        key: isImplicit ? keyOfImplicit(readLine(line).shape) : `line ${readLine(line).shape}`,
        says: like!.says!,
        value: isPlain ? null : Math.floor(like!.value * 100 + 1e-6) / 100,
        min: min ?? (max === undefined ? null : -max),
        counted: false,
        ids: filters.map(({ id }) => id),
        weight: worth + (weak ? WEAK[weak] : 0) + (isSpecial || like!.isFractured ? SPECIAL : 0),
        ...(max !== undefined && { isLess: true }),
        ...(!isPlain && readLine(line).numbers.length > 1 && { isMiddle: true }),
        ...(within && { within }),
        ...(isImplicit && { isImplicit })
      }
    ]
  })
  const below = compared.flatMap(({ keys: [shape = '', ...ids], says = [], worth }): Line[] => {
    const value = says.reduce((sum, line) => sum + middleOf(line), 0)
    return ids.length > 0 && value < 0
      ? [
          {
            key: isImplicit ? keyOfImplicit(shape) : `line ${shape}`,
            says,
            value: Math.round(value * 100) / 100,
            min: null,
            counted: false,
            ids,
            weight: worth,
            // The app's own search goes without it.
            isUnread: true,
            ...(isImplicit && { isImplicit })
          }
        ]
      : []
  })
  const order = own.map(withoutRange)
  const isBelow = (line: string): boolean => below.some(({ says }) => says.includes(line))
  const unknown = [...unsaid, ...compared.flatMap(({ says = [] }) => says)].filter(
    (line) => !isBelow(line)
  )
  return [
    ...[...known, ...below].toSorted(
      (a, b) => order.indexOf(a.says[0]!) - order.indexOf(b.says[0]!)
    ),
    ...(isImplicit ? [] : cannotAsk(unknown, true))
  ]
}

/** What the base gives, each with the site's own name for it. */
export function implicitsFrom(
  item: ItemLines,
  stats: TradeStats,
  numbers: readonly Line[],
  missed: readonly string[]
): readonly Line[] {
  // Which ones are fractured, and how high they came, is said of the item's own lines.
  const base = { ...item, tiers: new Map<string, number>(), fracturedLines: new Set<string>() }
  const known = linesFrom(item.implicits, base, implicitNames(stats), numbers, true)
  const asked = new Set(known.flatMap(({ says }) => says))
  const unread = new Set(
    missed.flatMap((line) => {
      const own = line.replace(/ \(implicit\)$/, '')
      return own === line ? [] : [withoutRange(own)]
    })
  )
  const others = item.implicits.map(withoutRange).filter((line) => !asked.has(line))
  return [
    ...known,
    ...cannotAsk(others).map((line): Line => ({
      ...line,
      key: `cannot ${keyOfImplicit(line.says[0]!)}`,
      isImplicit: true,
      ...((resistanceIn(line.says[0]!) > 0 || unread.has(line.says[0]!)) && { isUnread: true })
    }))
  ]
}

export const cannotAsk = (says: readonly string[], isUnread = false): readonly Line[] =>
  [...new Set(says)].map((line) => ({
    key: `cannot ${line}`,
    says: [line],
    value: null,
    min: null,
    counted: false,
    cannot: true,
    ids: [],
    weight: Infinity,
    ...(isUnread && { isUnread: true })
  }))
