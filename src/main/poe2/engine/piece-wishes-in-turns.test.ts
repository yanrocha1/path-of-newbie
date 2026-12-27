import { expect, it, vi } from 'vitest'
import { PhaseReadings, type PhaseReadingsHost } from './pob-engine-phase-readings'
import type { SendToEngine } from './pob-engine-readings'

vi.mock('./build-piece-wishes', () => ({
  findPieceWishes: async (send: SendToEngine) => {
    for (let at = 0; at < 6; at += 1) {
      await send({ op: 'recalc' })
    }
    return { status: 'good', wishes: [] }
  }
}))
vi.mock('./build-piece-judgement', () => ({
  judgePiece: async (send: SendToEngine) => send({ op: 'checkUp' })
}))

function engine() {
  const asked: string[] = []
  let last: Promise<unknown> = Promise.resolve()
  let fp = 'a'
  let onAsk = (): void => undefined
  const host: PhaseReadingsHost = {
    inTurn: (task) => {
      const turn = last.then(task, task)
      last = turn.catch(() => undefined)
      return turn
    },
    readyBuild: async () => ({ xml: '', fp, phase: {}, arrival: 1 }),
    canRunWorker: async () => true,
    isLatest: () => true,
    read: (reading) =>
      reading(async ({ op }) => {
        asked.push(op)
        await Promise.resolve()
        onAsk()
        return {}
      })
  }
  return {
    readings: new PhaseReadings(host),
    asked,
    change: () => (fp = 'b'),
    firstAsk: () => new Promise<void>((resolve) => (onAsk = resolve))
  }
}
const RING = { slot: 'Ring 1', level: 14 }

it('lets a copied item through between two questions about a piece', async () => {
  const { readings, asked, firstAsk } = engine()
  const started = firstAsk()
  const wishes = readings.pieceWishes(RING)
  await started
  await readings.judgePiece('an item')
  expect(asked.length).toBeLessThan(6)
  expect((await wishes).status).toBe('calculated')
})

it('keeps the answer until the build, the piece or the level changes', async () => {
  const { readings, asked, change } = engine()
  await readings.pieceWishes(RING)
  await readings.pieceWishes(RING)
  expect(asked).toHaveLength(6)
  await readings.pieceWishes({ ...RING, slot: 'Ring 2' })
  await readings.pieceWishes({ ...RING, level: 15 })
  expect(asked).toHaveLength(18)
  change()
  await readings.pieceWishes(RING)
  expect(asked).toHaveLength(24)
})

it('stops when another piece was opened, and keeps nothing of it', async () => {
  const { readings, asked, firstAsk } = engine()
  const stop = new AbortController()
  const started = firstAsk()
  const wishes = readings.pieceWishes(RING, stop.signal)
  await started
  stop.abort()
  expect(await wishes).toMatchObject({ reason: 'cancelled' })
  const before = asked.length
  await readings.pieceWishes(RING)
  expect(asked).toHaveLength(before + 6)
})
