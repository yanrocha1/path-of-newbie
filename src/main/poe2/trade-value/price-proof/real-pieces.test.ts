import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { createKeptAdsDesk } from '../../price-curve/kept-ads-desk'
import { copied } from '../wide-proof/ask-app.test-support'
import { RATES } from './pretend-piece.test-support'
import { READ_AT, REAL_PIECES, realMarket, simply } from './real-market.test-support'

let folder = ''
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'poe2-real-pieces-'))
})
afterAll(() => rm(folder, { recursive: true, force: true }))

const inExalted = (coin: string): number | null => RATES[coin] ?? null
const now = (): number => READ_AT

/** What the player paid and what they say each is worth: this counts for more than any market of pretend. */
it.each(
  REAL_PIECES.flatMap((piece) =>
    [
      { ...piece, copy: 'detailed' },
      { ...piece, text: simply(piece.text), copy: 'simple' }
    ].flatMap((one) => [
      { ...one, beside: 'alone' },
      { ...one, beside: 'with the curve' }
    ])
  )
)('$name is from $from to $to divine, by its $copy copy, $beside', async (piece) => {
  const curve =
    piece.beside === 'alone'
      ? undefined
      : createKeptAdsDesk({ folder: () => folder, league: CURRENT_TRADE_LEAGUE, now, inExalted })
  await curve?.erase()
  const { worth, searches, notKnown } = await copied(piece.text, realMarket(piece, READ_AT), {
    at: READ_AT,
    ...(curve && { curve })
  })
  expect(notKnown).toEqual([])
  expect(searches).toBeLessThanOrEqual(2)
  if (worth?.is !== 'range') {
    throw new Error(`no price: ${worth?.is}`)
  }
  const inDivine = (amount: number): number => (amount * RATES[worth.currency]!) / RATES.divine!
  const middle = inDivine(Math.sqrt(worth.low * worth.high))
  expect(middle).toBeGreaterThanOrEqual(piece.from)
  expect(middle).toBeLessThanOrEqual(piece.to)
  expect(inDivine(worth.low)).toBeLessThanOrEqual(piece.to)
  await curve?.erase()
})
