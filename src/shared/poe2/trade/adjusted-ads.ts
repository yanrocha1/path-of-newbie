// What the search of the lines the person chose found, beside the item itself.
import type { Adjustable, AdjustChosen, AdjustedWorth } from './adjust-lines'
import { keysOf } from './adjust-search'
import { keyOfImplicit } from './ad-values'
import { SEARCHED_UNWORN } from './copied-lines'
import type { Listed } from './listed'
import { asFloor } from './listed-range'
import { readLine, sameWords } from './trade-stats'
import { HEADER_NAMES, headerOf } from './waystone-header'

/** One for sale, for the person to look at. It never says who sells it. */
export type AdjustedAd = {
  readonly amount: number
  /** The site's own short name, as "exalted" or "alch". */
  readonly currency: string
  /** In ms. */
  readonly listedAt: number | null
  readonly itemLevel: number | null
  /** What it has of each line that was asked for, by its key. Null when the ad does not say. */
  readonly has: Readonly<Record<string, number | null>>
  /** The lines that were asked for and it does not have, by their keys. */
  readonly lacks?: readonly string[]
  /** Every line of the item was asked for and read in it, and it has no other. */
  readonly isWhole: boolean
  /** Its lines that the item does not have, as the site writes them. */
  readonly more: readonly string[]
}

type Line = Adjustable['lines'][number]

const valueIn = ({ gives = {} }: Listed, line: Line): number | undefined => {
  const key = keysOf(line).find((one) => Object.hasOwn(gives, one))
  return key === undefined ? undefined : gives[key]
}

/** Its name whatever gives it, but for what the base does. */
const anyKind = (id: string): string =>
  id.startsWith('implicit.') ? id : id.replace(/^[a-z]+\./, 'explicit.')

type AdText = NonNullable<Listed['lines']>[number]

/** A line without its numbers, apart from the same one of the base or of an enchantment. */
const nameOfText = (text: string, kind: string): string => {
  const words = sameWords(readLine(text).shape)
  return kind === 'implicit'
    ? keyOfImplicit(words)
    : kind === 'enchant'
      ? `${kind} ${words}`
      : words
}

/** What an ad has besides the lines of the item. Runes are of nobody: whoever buys puts their own. */
function moreThan({ item, lines }: Adjustable): (ad: Listed) => readonly string[] {
  const isUnworn = SEARCHED_UNWORN.includes(item.itemClass)
  const texts = new Set(
    (
      [
        ['own', item.mods],
        ['implicit', item.implicits],
        ['enchant', item.enchants]
      ] as const
    ).flatMap(([kind, all]) => all.map((line) => nameOfText(line, kind)))
  )
  const ids = new Set(lines.flatMap((line) => line.ids))
  const isOfItem = ({ text, kind, stat }: AdText): boolean =>
    (stat !== null &&
      ids.has(kind === 'implicit' ? stat : stat.replace(/^[a-z]+\./, 'explicit.'))) ||
    text.split('\n').every((line) => {
      const header = item.itemClass === 'Waystones' ? headerOf(line) : null
      return (
        texts.has(nameOfText(line, kind)) ||
        (header !== null && item.header[header.name] !== undefined)
      )
    })
  return ({ lines: all = [] }) =>
    all
      .filter((line) => line.kind !== 'rune' && !(isUnworn && line.kind === 'implicit'))
      .filter((line) => !isOfItem(line))
      .map(({ text }) => text.replaceAll('\n', ' '))
}

/** The cheapest first, as far as the app knows the rate of every coin; else as the site gave them. */
export function adsFound(
  of: Adjustable,
  chosen: readonly AdjustChosen[],
  listed: readonly Listed[],
  inExalted: (currency: string) => number | null,
  /** The search takes who is without some of them. */
  mayLack = false
): readonly AdjustedAd[] {
  const { lines, item, hasUnread } = of
  const isAsked = ({ key }: Line): boolean => chosen.some((one) => one.key === key)
  const asked = lines.filter((line) => line.value !== null && isAsked(line))
  const isMissing = (ad: Listed, line: Line): boolean =>
    ad.lines !== undefined &&
    !line.number &&
    valueIn(ad, line) === undefined &&
    !ad.lines.some(({ stat }) => stat !== null && line.ids.map(anyKind).includes(anyKind(stat)))
  // The sum of the resistances is no line of the item.
  const own = lines.filter(({ number }) => number !== 'resistance')
  const isAllAsked = own.every(isAsked)
  // What it seems to have more may be the very line that was not understood.
  const moreOf = hasUnread ? () => [] : moreThan(of)
  const hasMoreAbove = ({ gives = {} }: Listed): boolean =>
    HEADER_NAMES.some((name) => (gives[name] ?? 0) > 0 && !item.header[name])
  const atOnce = listed.filter(({ instant }) => instant)
  const asks = new Map(
    atOnce.map((ad) => [ad, ad.amount * (inExalted(ad.currency) ?? Number.NaN)] as const)
  )
  const isKnown = [...asks.values()].every(Number.isFinite)
  return (isKnown ? atOnce.toSorted((a, b) => asks.get(a)! - asks.get(b)!) : atOnce).map((ad) => {
    const more = moreOf(ad)
    const lacks = mayLack ? lines.filter((line) => isAsked(line) && isMissing(ad, line)) : []
    return {
      amount: ad.amount,
      currency: ad.currency,
      listedAt: ad.listedAt ?? null,
      itemLevel: ad.itemLevel ?? null,
      has: Object.fromEntries(
        asked
          .filter((line) => !lacks.includes(line))
          .map((line) => [line.key, valueIn(ad, line) ?? null])
      ),
      ...(lacks.length > 0 && { lacks: lacks.map(({ key }) => key) }),
      isWhole:
        isAllAsked &&
        more.length === 0 &&
        !hasMoreAbove(ad) &&
        own.every((line) => valueIn(ad, line) !== undefined),
      more
    }
  })
}

/** With none for sale, the line to let go first: the one people pay the least for. Null with only one. */
export function firstToLetGo(
  { lines }: Adjustable,
  chosen: readonly AdjustChosen[]
): string | null {
  const asked = lines.filter(({ key }) => chosen.some((one) => one.key === key))
  const [least] = asked.toSorted((a, b) => a.weight - b.weight)
  return asked.length > 1 && least && least.weight < Infinity ? least.key : null
}

/** Not more than a rounding of the site. */
const SAME = 1.001

/** Every one of them has less than the item, or as much, in all of its lines, asked for or not. */
function isAboveAll({ lines }: Adjustable, listed: readonly Listed[]): boolean {
  const own = lines.filter(({ cannot, number }) => !cannot && number !== 'resistance')
  return (
    listed.length > 0 &&
    listed.every((ad) => {
      const parts = own.flatMap((line) => {
        const value = valueIn(ad, line)
        // A number of the whole piece that the site left out says nothing.
        return value === undefined && line.number
          ? []
          : [
              {
                own: line.value ?? 1,
                ad: value === undefined ? 0 : line.value === null ? 1 : value
              }
            ]
      })
      return (
        ad.gives !== undefined &&
        parts.every((one) => one.ad <= one.own * SAME) &&
        parts.some((one) => one.ad * SAME < one.own)
      )
    })
  )
}

/** What they ask is only from where a better item goes up. */
export const fromAllBelow = (
  worth: AdjustedWorth,
  of: Adjustable,
  listed: readonly Listed[]
): AdjustedWorth =>
  worth.is === 'range' && !worth.atLeast && isAboveAll(of, listed)
    ? { ...worth, ...asFloor(worth) }
    : worth
