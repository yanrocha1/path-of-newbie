import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { headOfItem, type CopiedItemCard } from '../../../shared/poe2/copied-item'
import { createCopiedItemDesk } from '../copied-item/copied-item-desk'
import { ownPieces } from './own-pieces'

const RING =
  'Item Class: Rings\nRarity: Rare\nTwin Loop\nSapphire Ring\n--------\n+20% to Cold Resistance'
const OLD = RING.replace('Twin', 'Old')

let folder: string
let pieces: ReturnType<typeof ownPieces>
let cards: ReturnType<typeof createCopiedItemDesk>

const texts = async (): Promise<string[]> => (await pieces.texts()).map(({ text }) => text)
const worn = async (): Promise<unknown> =>
  Object.fromEntries((await pieces.texts()).map(({ slot, text }) => [slot, headOfItem(text).name]))
const kept = (): CopiedItemCard['kept'] => cards.card()?.kept

/** What pressing the button of the card does. */
async function press(slot: 'Ring 1' | 'Ring 2'): Promise<void> {
  const where = await pieces.wear([{ slot, text: RING }])
  cards.piecesChanged(await texts(), where ? { text: RING, where } : undefined)
}

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-equal-'))
  pieces = ownPieces(folder, () => ({ is: 'anyone' }))
  cards = createCopiedItemDesk({
    judge: async () => ({ reading: null, worn: 'Ring 1' }),
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    wear: async (text) => {
      const where = await pieces.wearWhereFits(text, null)
      return where
        ? { is: 'kept', ...where, character: null }
        : { is: 'not-kept', why: 'which-character' }
    },
    changed: () => {}
  })
})
afterEach(() => {
  cards.clear()
  rmSync(folder, { recursive: true, force: true })
})

it('keeps the second of two equal rings once the person says where it is', async () => {
  await pieces.wear([{ slot: 'Ring 2', text: OLD }])
  await cards.wearing(RING)
  await cards.wearing(RING)
  // Nobody can tell the second one from the first copied again.
  expect(kept()).toMatchObject({ slot: 'Ring 1', already: true })
  expect(kept()).not.toHaveProperty('equal')
  await press('Ring 2')
  expect(await worn()).toEqual({ 'Ring 1': 'Twin Loop', 'Ring 2': 'Twin Loop' })
  expect(cards.card()).toMatchObject({
    kept: { slot: 'Ring 2', already: false, instead: ['Old Loop'], equal: ['Ring 1'] },
    result: { answer: 'same', place: { slot: 'Ring 2' } }
  })
  await cards.wearing(RING)
  expect(kept()).toMatchObject({ slot: 'Ring 1', already: true, equal: ['Ring 2'] })
})

it('no longer says that there are two after that is undone', async () => {
  await cards.wearing(RING)
  await press('Ring 2')
  expect(kept()).toMatchObject({ slot: 'Ring 2', equal: ['Ring 1'] })
  await pieces.undo()
  cards.piecesChanged(await texts())
  expect(await worn()).toEqual({ 'Ring 1': 'Twin Loop' })
  expect(kept()).toBeUndefined()
})

it('says nothing of a second one for a ring like no other', async () => {
  await pieces.wear([{ slot: 'Ring 1', text: OLD }])
  expect(await pieces.wear([{ slot: 'Ring 2', text: RING }])).toBeNull()
})
