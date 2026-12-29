import { FIRST_AT_THE_END } from '../../../shared/poe2/live'
import { PRICE_CURRENCIES } from '../../../shared/poe2/prices'
import {
  blockFor,
  blockStarts,
  INTERVALS,
  isDone,
  leftOf,
  LONGEST_LINE,
  money,
  pieceAt,
  spentOf,
  USUAL_INTERVAL,
  type ShoppingList,
  type ShoppingPiece
} from '../../../shared/poe2/shopping'
import { shoppingData } from '../../../shared/poe2/shopping/shopping-told'
import type { PersonNow } from './choose-build'
import { fieldsOf, listIn, nameIn, numberIn } from './read-changes'
import {
  amountIn,
  balanceWords,
  blockWords,
  levelOf,
  moneyWords,
  placeIn,
  type ShoppingParts
} from './shopping-words'
import { ToolRefused } from './tool-refused'

const MOST_NEEDS = 6
const END_GOAL = 75
const LAST_PENALTY = 60

const lineIn = (raw: unknown, field: string, isAsked: boolean): string => {
  if (raw === undefined || raw === null || raw === '') {
    if (isAsked) {
      throw new ToolRefused(`Each piece needs "${field}".`)
    }
    return ''
  }
  // A line that is too long is cut in the player's face: better that the AI writes a short one.
  if (typeof raw !== 'string' || raw.length > LONGEST_LINE) {
    throw new ToolRefused(`"${field}" must be one line, up to ${LONGEST_LINE} letters.`)
  }
  return raw.replace(/[\p{C}\s]+/gu, ' ').trim()
}

function planned(raw: unknown): ShoppingPiece {
  const of = fieldsOf(raw)
  const place = placeIn(of.place)
  const needs = listIn(of.needs).map((one) => lineIn(one, 'needs', false))
  const from = of.from_level ?? null
  const to = of.to_level ?? null
  return {
    place,
    what: lineIn(of.what, 'what', true),
    why: lineIn(of.why, 'why', true),
    old: lineIn(of.old, 'old', true),
    needs: needs.filter(Boolean).slice(0, MOST_NEEDS),
    levels:
      from === null || to === null
        ? null
        : [numberIn(from, 'from_level', 1, 100), numberIn(to, 'to_level', 1, 100)],
    most: amountIn(of.most, 'most'),
    inSet: of.in_set === true || of.in_set === 'true',
    spares: null,
    status: 'planned',
    offer: null,
    paid: 0,
    isWorn: false,
    wasOn: null,
    mayWear: null
  }
}

/** The new plan over the old one: what was bought stays bought, and a link the player has stays theirs
 *  while the plan still wants that place. */
export function planOver(
  old: ShoppingList | null,
  pieces: readonly ShoppingPiece[]
): readonly ShoppingPiece[] {
  const kept = (old?.pieces ?? []).filter(({ status }) => status === 'bought')
  const bought = new Set(kept.map(({ place }) => place))
  return [
    ...pieces
      .filter(({ place }) => !bought.has(place))
      .map((one) => {
        const was = old && pieceAt(old, one.place)
        return was?.status === 'waiting' ? { ...one, status: was.status, offer: was.offer } : one
      }),
    ...kept
  ]
}

export async function seeShopping({
  desk,
  person,
  build,
  priceOf
}: ShoppingParts): Promise<string> {
  const [list, who, brought] = await Promise.all([
    desk.read(),
    person().catch((): PersonNow => 'not-known'),
    build()
  ])
  return [
    ...(list
      ? [shoppingData(list), moneyWords(list), balanceWords(list)]
      : [
          'There is no list in this build yet. Ask how much they have, if they did not say, and make the whole plan with plan_shopping.'
        ]),
    ...blockWords(brought, levelOf(who, brought), list, priceOf)
  ].join('\n')
}

export async function planShopping(
  parts: ShoppingParts,
  args: Record<string, unknown>,
  signal: AbortSignal
): Promise<string> {
  const { desk } = parts
  const [who, build, folder] = await Promise.all([
    parts.person().catch((): PersonNow => 'not-known'),
    parts.build(),
    desk.folder()
  ])
  const level = levelOf(who, build)
  const wanted = args.pieces === undefined ? null : listIn(args.pieces).map(planned)
  if (wanted && new Set(wanted.map(({ place }) => place)).size < wanted.length) {
    throw new ToolRefused('One piece for each place: a place came twice.')
  }
  const currency = PRICE_CURRENCIES.find(
    (one) => one === nameIn(args.currency, 'currency').toLowerCase()
  )
  if (args.currency !== undefined && !currency) {
    throw new ToolRefused(`"currency" must be one of: ${PRICE_CURRENCIES.join(', ')}.`)
  }
  const has = args.has === undefined ? null : amountIn(args.has, 'has')
  const every =
    args.every === undefined ? null : numberIn(args.every, 'every', INTERVALS.least, INTERVALS.most)
  const goal =
    args.resistance_goal === undefined
      ? null
      : numberIn(args.resistance_goal, 'resistance_goal', 0, 90)
  const penalty =
    args.penalty === undefined ? null : numberIn(args.penalty, 'penalty', 0, LAST_PENALTY)
  const isEnd = level !== null && level >= FIRST_AT_THE_END

  await desk.change((old) => {
    if (!old && (has === null || !currency || !wanted?.length)) {
      throw new ToolRefused(
        'A new list needs "has" (how much the player said they have), "currency" and "pieces". Ask what is missing; never suppose how much they have.'
      )
    }
    // A finished list gives place to the next one.
    const base = old && !(isDone(old) && wanted) ? old : null
    const isOtherMoney = base && currency && currency !== base.currency
    if (isOtherMoney && base.pieces.some(({ status }) => status !== 'planned')) {
      throw new ToolRefused(
        `This list counts in ${base.currency}, with pieces already found in it: go on in that currency.`
      )
    }
    const interval = every ?? old?.every ?? USUAL_INTERVAL
    const pieces = wanted ? planOver(base, wanted) : (base?.pieces ?? old?.pieces ?? [])
    const spent = spentOf({ pieces })
    return {
      version: 1,
      currency: currency ?? old!.currency,
      // They say what they have now, with what they already bought paid.
      budget: has === null ? (base?.budget ?? leftOf(old!)) : money(has + spent),
      every: interval,
      block:
        wanted && !base?.pieces.length && build && level !== null
          ? (blockFor(blockStarts(build, interval), level, old && isDone(old) ? old.block : null)
              ?.at ?? null)
          : (base?.block ?? old?.block ?? null),
      goal: goal ?? base?.goal ?? (isEnd ? END_GOAL : 0),
      penalty: penalty ?? base?.penalty ?? null,
      pieces,
      balance: base?.balance ?? null,
      news: base?.news ?? null,
      at: old?.at ?? 0
    }
  }, folder)
  const list = await desk.recount(folder, signal)
  return [
    'The list is in the "O que melhorar" ("What to improve") tab of this build. Nothing was asked of the trade site.',
    ...(list
      ? [
          shoppingData(list),
          moneyWords(list),
          // Before any purchase the balance is of what they wear now.
          balanceWords(list)
        ]
      : []),
    'Say in one or two sentences what comes first and why, without repeating the list. Look for a piece only when the player says they are ready to buy: those outside the set one or two at a time, and those in the set together, with choose_set.'
  ].join('\n')
}
