import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { RATES, type PretendAd } from '../price-proof/pretend-piece.test-support'
import { askedForAsGood } from './as-good-for-less.test-support'
import { copied, inTheChat, isKnownAsBought, type Heard } from './ask-app.test-support'
import { copiedText, type Copy } from './copied-text.test-support'
import type { Piece } from './kinds.test-support'
import { priceOf } from './pieces.test-support'
import type { Item } from './wide-collection.test-support'
import { byWorth, rolledAt, tierMoved, without } from './moved-pieces.test-support'
import { marketFor } from './wide-market.test-support'

/** What cannot be, whatever anybody asks for the piece. */
export const CHECKS = [
  'language',
  'detail',
  'order',
  'chat',
  'shopping',
  'enchant',
  'cheaper-as-good',
  'better-roll',
  'better-tier',
  'without-best',
  'worse-tier',
  'searches',
  'not-read',
  'unknown-filter'
] as const
export type Check = (typeof CHECKS)[number]
export type Contradiction = {
  readonly check: Check
  /** `closed`: a number that denies another. `floor`: one of the two was only "from so much up".
   *  `silence`: in one of the two the app said nothing. */
  readonly how: 'closed' | 'floor' | 'silence' | 'words'
  /** How many times one is the other. */
  readonly times: number
  readonly said: string
}

export function inExalted(worth: CopiedWorth | null): {
  readonly low: number
  readonly high: number
  readonly middle: number
  readonly isFloor: boolean
} | null {
  if (worth?.is !== 'range') {
    return null
  }
  const [low, high] = [worth.low * RATES[worth.currency], worth.high * RATES[worth.currency]]
  return { low, high, middle: Math.sqrt(low * high), isFloor: worth.atLeast === true }
}

/** Below this, what the coins are rounded to says more than the app. */
const NOTHING = 3
const SAME = 1.05

function same(check: Check, one: Heard, other: Heard): readonly Contradiction[] {
  const [a, b] = [inExalted(one.worth), inExalted(other.worth)]
  const said = `${one.card} | ${other.card}`
  if (!a || !b) {
    return one.worth?.is === other.worth?.is ? [] : [{ check, how: 'silence', times: 1, said }]
  }
  const times = Math.max(a.middle / b.middle, b.middle / a.middle)
  if (times > SAME) {
    return [{ check, how: a.isFloor || b.isFloor ? 'floor' : 'closed', times, said }]
  }
  return a.isFloor === b.isFloor ? [] : [{ check, how: 'words', times: 1, said }]
}
/** Nobody pays the number said when as good a piece is for sale for less. With `traps` in the market,
 *  only the one after them counts. */
function cheaperAsGood(
  piece: Piece,
  heard: Heard,
  ads: readonly PretendAd[],
  traps: number
): readonly Contradiction[] {
  const said = inExalted(heard.worth)
  const asked = askedForAsGood(piece, ads)
  const cheapest = asked[traps]
  return said &&
    cheapest !== undefined &&
    said.low > SAME * cheapest &&
    said.low - cheapest > NOTHING
    ? [
        {
          check: 'cheaper-as-good',
          how: said.isFloor ? 'floor' : 'closed',
          times: said.low / cheapest,
          said: `${heard.card} | à venda por ${cheapest.toFixed(1)} Exalted`
        }
      ]
    : []
}
/** `better` cannot be told to be worth less than `worse`. */
function ordered(check: Check, better: Heard, worse: Heard): readonly Contradiction[] {
  const [more, less] = [inExalted(better.worth), inExalted(worse.worth)]
  const said = `melhor: ${better.card} | pior: ${worse.card}`
  if (!more || !less) {
    return !more && less && less.middle > NOTHING ? [{ check, how: 'silence', times: 1, said }] : []
  }
  const times = less.middle / more.middle
  return times > SAME && less.middle - more.middle > NOTHING
    ? [{ check, how: more.isFloor || less.isFloor ? 'floor' : 'closed', times, said }]
    : []
}

const numbersOf = (text: string, isPortuguese: boolean): readonly number[] =>
  (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((one) =>
    Number(isPortuguese ? one.replaceAll('.', '').replace(',', '.') : one.replaceAll(',', ''))
  )
/** The card and the chat read the same answer of the site, each in its own words. */
async function chatOf(
  text: string,
  ads: readonly PretendAd[],
  card: Heard
): Promise<readonly Contradiction[]> {
  const chat = await inTheChat(text, ads)
  const own = /ask (?:up to |about )?([\d.,]+(?: to [\d.,]+)? \w+)/.exec(chat.text)?.[1]
  const said = `card: ${card.card} | chat: ${chat.text.slice(0, 160)}`
  const wrong = (how: Contradiction['how']): readonly Contradiction[] => [
    { check: 'chat', how, times: 1, said }
  ]
  const more =
    chat.searches > 2
      ? [{ check: 'searches', how: 'words', times: chat.searches, said: 'chat' } as const]
      : []
  if (card.worth?.is !== 'range') {
    return own ? wrong('silence') : more
  }
  if (!own) {
    return wrong('silence')
  }
  const isFloor = /from [\d.,]+(?: to [\d.,]+)? \w+ up|from there up/.test(chat.text)
  const [shown, told] = [numbersOf(card.card, true), numbersOf(own, false)]
  if (isFloor !== (card.worth.atLeast === true)) {
    return wrong('floor')
  }
  return shown.every((one) => told.includes(one)) || /menos de|até/.test(card.card)
    ? more
    : wrong('closed')
}

const textOf = (piece: Piece, copy: Copy): string => copiedText(piece, copy)

/** Everything about one item: what the app says of it, and what it says when the same is asked otherwise. */
export async function lookAt({ id, piece, copy }: Item): Promise<{
  readonly heard: Heard
  readonly contradictions: readonly Contradiction[]
}> {
  const ads = marketFor(piece, id, true)
  const ask = (of: Piece, how: Partial<Copy> = {}, from = ads): Promise<Heard> =>
    copied(textOf(of, { ...copy, ...how }), from)
  const heard = await ask(piece)
  const found: Contradiction[] = []
  const note = (all: readonly Contradiction[]): void => void found.push(...all)
  const inEnglish = copy.language === 'en' ? heard : await ask(piece, { language: 'en' })
  const inPortuguese = copy.language === 'pt' ? heard : await ask(piece, { language: 'pt' })
  note(same('language', inEnglish, inPortuguese))
  note(same('detail', heard, await ask(piece, { isDetailed: !copy.isDetailed })))
  if (piece.affixes.length > 1) {
    note(same('order', heard, await ask(piece, { isTurned: true })))
  }
  note(await chatOf(textOf(piece, { ...copy, language: 'en' }), ads, inEnglish))
  if (piece.corruption && copy.isDetailed) {
    note(same('enchant', heard, await ask(piece, { isEnchantSaid: true })))
  }
  // Only what the person wears goes in the list.
  if (
    piece.affixes.length > 0 &&
    !piece.isUnidentified &&
    !/^(?:tablet|waystone|relic)$/.test(piece.kind)
  ) {
    for (const language of ['en', 'pt'] as const) {
      if (!(await isKnownAsBought(piece, textOf(piece, { ...copy, language })))) {
        note([
          {
            check: 'shopping',
            how: 'words',
            times: 1,
            said: `comprado pela lista e copiado em ${language}`
          }
        ])
      }
    }
  }
  if (!piece.isUnidentified) {
    note(cheaperAsGood(piece, heard, ads, 2))
  }
  if (heard.searches > 2) {
    note([{ check: 'searches', how: 'words', times: heard.searches, said: heard.card }])
  }
  note(inPortuguese.missed.map((said) => ({ check: 'not-read', how: 'words', times: 1, said })))
  note(heard.notKnown.map((said) => ({ check: 'unknown-filter', how: 'words', times: 1, said })))

  if (piece.affixes.length > 0 && !piece.isUnidentified) {
    // The same people sell the same things for all of these: only the piece in the person's hand changes.
    const clean = marketFor(piece, id, false)
    const plain = await ask(piece, {}, clean)
    note(cheaperAsGood(piece, plain, clean, 0))
    const order = byWorth(piece)
    const last = priceOf(piece)
    for (const at of order.slice(0, 2)) {
      if (piece.affixes[at].at < 0.8) {
        note(ordered('better-roll', await ask(rolledAt(piece, at, 1), {}, clean), plain))
      }
      const better = piece.unique ? null : tierMoved(piece, at, -1)
      if (better && priceOf(better) >= last) {
        note(ordered('better-tier', await ask(better, {}, clean), plain))
      }
    }
    if (!piece.unique) {
      const [best] = order
      const worse = tierMoved(piece, best, 2) ?? tierMoved(piece, best, 1)
      if (worse && priceOf(worse) <= last) {
        note(ordered('worse-tier', plain, await ask(worse, {}, clean)))
      }
      // A piece without its best line may be another thing: only when that line was worth something.
      const rest = without(piece, best)
      if (rest.affixes.length > 0 && last > 1.2 * priceOf(rest)) {
        note(ordered('without-best', plain, await ask(rest, {}, clean)))
      }
    }
  }
  return { heard, contradictions: found }
}
