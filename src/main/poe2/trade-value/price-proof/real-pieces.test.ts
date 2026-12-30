import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { createKeptAdsDesk } from '../../price-curve/kept-ads-desk'
import { copied, inTheChat } from '../wide-proof/ask-app.test-support'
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

it.each([[[48, 60]], [[50, 55, 60]], [[48, 50, 55, 60]]])(
  'a few more who dream with %j do not raise the real chest',
  async (dreams) => {
    const chest = REAL_PIECES[0]!
    const real = realMarket(chest, READ_AT)
    const like = real.find(({ piece, amount }) => piece.sockets === 3 && amount === 30)!
    const more = dreams.map((amount) => ({ ...like, amount, seller: `Pretend#dream${amount}` }))
    const { worth } = await copied(chest.text, [...real, ...more], { at: READ_AT })
    if (worth?.is !== 'range') {
      throw new Error(`no price: ${worth?.is}`)
    }
    expect(worth).toMatchObject({ atLeast: true, currency: 'divine' })
    expect(worth.low).toBeCloseTo(30)
    expect(worth).not.toHaveProperty('closest')
  }
)

it('a real piece near its best is never told as a low closed value, on the card nor in the chat', async () => {
  const cowl = REAL_PIECES.find(({ name }) => name === 'Skull Cowl')!
  // Fractured, its value would not be closed for another reason.
  const text = simply(cowl.text).replace(/ \(fractured\)|\n-+\s*\nFractured Item/g, '')
  const cheap = realMarket(cowl, READ_AT).map((ad, at) => ({
    ...ad,
    amount: 5 + (at % 3),
    currency: 'chaos'
  }))
  const { worth, card } = await copied(text, cheap, { at: READ_AT })
  expect(worth).toMatchObject({ is: 'range', atLeast: true, trust: 'low', why: 'near-best' })
  expect(card).toMatch(/^a partir de \d/)
  const { text: told } = await inTheChat(text, cheap)
  expect(told).toContain('It has 94% of the most energy shield a helmet can have.')
  expect(told).toContain('never a closed range or a lower number')
})
