import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isPortugueseItem } from '../../../../shared/poe2/copied-item'
import {
  readBaseFacts,
  readTradeStats,
  readUniqueRolls,
  type CopiedWorth
} from '../../../../shared/poe2/trade'
import { paidFor } from '../../../../shared/poe2/shopping/paid-for'
import { adText } from '../../../../shared/poe2/trade-tools'
import { itemInEnglish } from '../../item-language'
import { createAskingForAi } from '../../trade-tools/asking-for-ai'
import { toldItemToSell } from '../../trade-tools/item-to-sell'
import { NOW } from '../price-proof/goods-market.test-support'
import { openMarket } from '../price-proof/pretend-market.test-support'
import { RATES, type PretendAd } from '../price-proof/pretend-piece.test-support'
import { STATS_FILE, UNIQUES_FOLDER } from '../price-proof/trade-stat-texts.test-support'
import { NO_LIMITS } from '../trade-limits'
import { createTradeSite } from '../trade-site'
import { createTradeTurns } from '../trade-turns'
import { createTradeValueDesk } from '../trade-value-desk'
import { onSite } from './wide-market.test-support'
import type { Piece } from './kinds.test-support'

// The words are of the window's code, that the main one may not import: only this proof looks at both.
const WINDOW = join(import.meta.dirname, '../../../../renderer/src/poe2')
const { textsIn }: { textsIn: (language: string) => unknown } = await import(
  /* @vite-ignore */ join(WINDOW, 'i18n/texts.ts')
)
const {
  sayWorth
}: { sayWorth: (worth: CopiedWorth, texts: unknown, now: number) => { readonly value: string } } =
  await import(/* @vite-ignore */ join(WINDOW, 'prices/price-words.ts'))

const luaIn = (folder: string): readonly string[] =>
  readdirSync(folder)
    .filter((name) => name.endsWith('.lua'))
    .map((name) => readFileSync(join(folder, name), 'utf8'))
const STATS = readTradeStats(STATS_FILE)
const UNIQUES = readUniqueRolls(luaIn(UNIQUES_FOLDER))
const BASES = readBaseFacts(luaIn(join(UNIQUES_FOLDER, '../Bases')))

/** The app with everything of its own, in front of a market of pretend. */
export type Beside = {
  readonly curve?: Parameters<typeof createTradeValueDesk>[0]['curve']
  readonly at?: number
}
function openApp(ads: readonly PretendAd[], { curve, at = NOW }: Beside = {}) {
  let clock = at
  const market = openMarket(ads, () => clock)
  const outside = {
    stats: async () => STATS,
    uniques: async () => UNIQUES,
    bases: async () => BASES,
    site: createTradeSite('http://pretend.test', market.fetchFn),
    league: 'Pretend League',
    inExalted: (coin: string) => RATES[coin] ?? null,
    hasOldRates: () => false,
    ...(curve && { curve }),
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async (ms: number) => {
      clock += ms
    }
  }
  const turns = createTradeTurns(outside)
  return { market, turns, desk: createTradeValueDesk(outside, turns), now: () => clock }
}

export type Heard = {
  readonly worth: CopiedWorth | null
  readonly searches: number
  readonly notKnown: readonly string[]
  readonly missed: readonly string[]
  /** What the card has as its number, in Portuguese. */
  readonly card: string
}
/** Copies the item as the person does. */
export async function copied(
  text: string,
  ads: readonly PretendAd[],
  beside?: Beside
): Promise<Heard> {
  const { market, desk } = openApp(ads, beside)
  const english = isPortugueseItem(text) ? await itemInEnglish(text) : { text, missed: [] }
  let worth: CopiedWorth | null = null
  await desk.of(english.text, new AbortController().signal, (one) => (worth = one), english.missed)
  return {
    worth,
    searches: market.queries.length,
    notKnown: market.notKnown,
    missed: english.missed,
    card: worth ? sayWorth(worth, textsIn('pt'), NOW).value : ''
  }
}

/** The same item, asked about in the chat. The person's AI writes it in English, as the app tells it to. */
export async function inTheChat(text: string, ads: readonly PretendAd[]) {
  const { market, turns, desk, now } = openApp(ads)
  const told = await toldItemToSell(
    { item_to_sell: text },
    {
      value: desk,
      asking: createAskingForAi(turns),
      now,
      league: 'Pretend League',
      why: ({ is }) => `not answered: ${is}`
    }
  )
  return { text: told?.text ?? '', searches: market.queries.length }
}

/** Whether what was bought by the app's shopping list is known again when the person copies it. */
export async function isKnownAsBought(piece: Piece, text: string): Promise<boolean> {
  const seen: PretendAd = {
    piece: onSite(piece),
    amount: 7,
    currency: 'chaos',
    instant: true,
    seller: 'Pretend#0',
    listedAt: NOW,
    standsFor: 1
  }
  const site = createTradeSite('http://pretend.test', openMarket([seen], () => NOW).fetchFn)
  const found = await site.search(
    { status: { option: 'securable' }, stats: [], filters: { type_filters: { filters: {} } } },
    'Pretend League'
  )
  const ads = found.is === 'ok' ? await site.ads(found.value) : found
  if (ads.is !== 'ok' || !ads.value[0]) {
    throw new Error('The pretend site did not give the ad back')
  }
  const english = isPortugueseItem(text) ? await itemInEnglish(text) : { text }
  const piece7 = {
    status: 'bought',
    paid: 7,
    offer: { text: adText(ads.value[0]), cost: 7, amount: 7, currency: 'chaos' }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only these fields of the list are read.
  const list = { currency: 'chaos', pieces: [piece7] } as unknown as Parameters<typeof paidFor>[0]
  return paidFor(list, english.text)?.amount === 7
}
