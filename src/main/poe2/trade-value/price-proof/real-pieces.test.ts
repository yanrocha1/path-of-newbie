import { expect, it } from 'vitest'
import { copied } from '../wide-proof/ask-app.test-support'
import { RATES } from './pretend-piece.test-support'
import { REAL_PIECES, realMarket, simply } from './real-market.test-support'

/** What the player paid and what they say each is worth: this counts for more than any market of pretend. */
it.each(
  REAL_PIECES.flatMap((piece) => [
    { ...piece, copy: 'detailed' },
    { ...piece, text: simply(piece.text), copy: 'simple' }
  ])
)('$name is from $from to $to divine, by its $copy copy', async (piece) => {
  const { worth, searches, notKnown } = await copied(piece.text, realMarket(piece))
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
})
