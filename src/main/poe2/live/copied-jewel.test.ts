import { expect, it } from 'vitest'
import type { WornPiece } from '../../../shared/poe2/live'
import { ownCopiedInTurns, type OwnForCopied } from './own-copied'
import { HERALD, SHIELD, SMALL_SHIELD } from './own-jewels.test-support'
import type { PassivePoints } from './passive-points'

const FULL: readonly WornPiece[] = [
  { slot: 'Jewel 101', text: SHIELD },
  { slot: 'Jewel 102', text: SMALL_SHIELD }
]
/** The places where the engine is asked about the jewel. */
async function placesOf(pieces: readonly WornPiece[], taken: readonly number[]) {
  const byId = new Map([101, 102, 103].map((id) => [id, { isSocket: true }]))
  const has: OwnForCopied = {
    stage: { spec: 1, itemSet: 1, skillSet: 1, configSet: 1 },
    level: 90,
    points: { taken, all: { byId } as unknown as PassivePoints },
    pieces
  }
  const reading = { status: 'calculated', phaseKey: '', values: null }
  const service = { readAs: async () => reading } as unknown as Parameters<
    typeof ownCopiedInTurns
  >[0]
  return (await ownCopiedInTurns(service)(HERALD, new AbortController().signal, has))?.mine ?? null
}

it('compares a jewel with the empty sockets while there is one, for nothing comes out of it', async () => {
  expect(await placesOf(FULL.slice(0, 1), [101, 102, 103])).toEqual(['Jewel 102', 'Jewel 103'])
  expect(await placesOf(FULL, [101, 102])).toEqual(['Jewel 101', 'Jewel 102'])
  // The empty one was given back in the game.
  expect(await placesOf(FULL.slice(0, 1), [101])).toEqual(['Jewel 101'])
  expect(await placesOf([], [101, 102])).toBeNull()
})
