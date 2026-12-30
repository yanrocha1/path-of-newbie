import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'
import {
  CURRENT_TRADE_LEAGUE,
  readBaseFacts,
  readTradeStats,
  readUniqueRolls,
  type BaseFacts,
  type TradeStats,
  type UniqueRolls
} from '../../../shared/poe2/trade'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { createKeptAdsDesk } from '../price-curve/kept-ads-desk'
import type { PriceDesk } from '../prices/price-desk'
import { readStatTexts, type StatTexts } from '../../../shared/poe2/trade-tools'
import { portugueseNames } from '../item-language'
import { playerReader } from '../trade-tools/player-now'
import type { LiveState } from '../../../shared/poe2/live'
import type { Poe2BuildStore } from '../build/build-store'
import { paidFor, type Paid } from '../../../shared/poe2/shopping/paid-for'
import { shoppingShelf } from '../shopping/shopping-shelf'
import { createTradeTools } from '../trade-tools/trade-tools'
import { setTradeTools } from '../trade-tools/trade-tools-door'
import { readTradeLimits, saveTradeLimits, type TradeLimits } from './trade-limits'
import { createTradeSite, tradeSiteAddress } from './trade-site'
import { createTradeTurns } from './trade-turns'
import { createTradeValueDesk, type TradeValueDesk } from './trade-value-desk'

export type { TradeValueDesk }

const readStatsFile = (): Promise<string> =>
  readFile(join(getPobEngineResourcePaths().pobRoot, 'src', 'Data', 'TradeSiteStats.lua'), 'utf8')

let texts: Promise<StatTexts> | null = null

/** The same list the other way around, for what the AI looks for. */
function statTexts(): Promise<StatTexts> {
  texts ??= readStatsFile().then(readStatTexts)
  texts.catch(() => {
    texts = null
  })
  return texts
}

let stats: Promise<TradeStats> | null = null

/** The list of the site's names comes with Path of Building; it is only read for the first item. */
export function tradeStats(): Promise<TradeStats> {
  stats ??= readStatsFile().then(readTradeStats)
  stats.catch(() => {
    stats = null
  })
  return stats
}

let uniques: Promise<UniqueRolls> | null = null

const readDataOf = async (name: string): Promise<string[]> => {
  const folder = join(getPobEngineResourcePaths().pobRoot, 'src', 'Data', name)
  const names = await readdir(folder)
  return Promise.all(
    names.filter((one) => one.endsWith('.lua')).map((one) => readFile(join(folder, one), 'utf8'))
  )
}

let bases: Promise<BaseFacts> | null = null

export function baseFacts(): Promise<BaseFacts> {
  bases ??= readDataOf('Bases').then(readBaseFacts)
  bases.catch(() => {
    bases = null
  })
  return bases
}

/** What varies in each unique also comes with Path of Building. */
export function uniqueRolls(): Promise<UniqueRolls> {
  uniques ??= readDataOf('Uniques').then(readUniqueRolls)
  uniques.catch(() => {
    uniques = null
  })
  return uniques
}

/** Null in a version of the app that never asks the trade site. The AI's tools open with it: whoever
 *  asks, the site has one line and one set of limits. */
export function openTradeValues(
  store: Parameters<typeof playerReader>[0] & Pick<Poe2BuildStore, 'getUserDataDir' | 'ownFolder'>,
  prices: Pick<PriceDesk, 'inExalted' | 'hasOldRates' | 'ofPile'>,
  /** Who is played: what the character can use is in what the AI looks for. */
  live: () => LiveState
): TradeValueDesk | null {
  // An installed copy made for a test may be given the pretend site too.
  const isReal = app.isPackaged && POE2_APP_IDENTITY.testCopy !== true
  const address = tradeSiteAddress(isReal, process.env)
  if (!POE2_APP_IDENTITY.tradeValues || address === null) {
    setTradeTools(null)
    return null
  }
  const folder = (): string => store.getUserDataDir()
  const player = playerReader(store, live)
  const known = {
    stats: tradeStats,
    uniques: uniqueRolls,
    bases: baseFacts,
    inExalted: prices.inExalted,
    hasOldRates: prices.hasOldRates
  }
  const site = {
    site: createTradeSite(address),
    league: CURRENT_TRADE_LEAGUE,
    remember: () => readTradeLimits(folder(), Date.now()),
    save: (limits: TradeLimits) => saveTradeLimits(folder(), limits)
  }
  const turns = createTradeTurns(site)
  const shopping = shoppingShelf(() => store.ownFolder())
  const paid = async (text: string): Promise<Paid | null> => {
    const list = await shopping.read()
    return list && paidFor(list, text)
  }
  const curve = createKeptAdsDesk({
    folder,
    league: CURRENT_TRADE_LEAGUE,
    now: Date.now,
    inExalted: prices.inExalted
  })
  const desk = createTradeValueDesk({ ...site, ...known, paid, curve }, turns)
  setTradeTools(
    createTradeTools({
      turns,
      texts: statTexts,
      player,
      value: desk,
      ofPile: prices.ofPile,
      inEnglish: portugueseNames,
      ...known
    })
  )
  return desk
}
