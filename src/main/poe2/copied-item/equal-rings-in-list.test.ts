import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { headOfItem, sameItem } from '../../../shared/poe2/copied-item'
import type { OwnSlot } from '../../../shared/poe2/live'
import { ownPieces } from '../live/own-pieces'
import { createCopiedItemDesk } from './copied-item-desk'
import { createCopiedList } from './copied-list-desk'
import type { JudgedCopy } from './copied-result'

const RING =
  'Item Class: Rings\nRarity: Rare\nTwin Loop\nSapphire Ring\n--------\n+20% to Cold Resistance'
const OLD = RING.replace('Twin', 'Old')

let folder: string
let pieces: ReturnType<typeof ownPieces>
let list: ReturnType<typeof createCopiedList>
let cards: ReturnType<typeof createCopiedItemDesk>

const worn = async (): Promise<unknown> =>
  Object.fromEntries((await pieces.texts()).map(({ slot, text }) => [slot, headOfItem(text).name]))
const listed = (): unknown => list.state().items.map(({ group, place }) => [group, place?.slot])

/** Both are told of every change of the pieces, as the app does. */
async function told(where?: Parameters<typeof cards.piecesChanged>[1]): Promise<void> {
  cards.piecesChanged(
    (await pieces.texts()).map(({ text }) => text),
    ...(where ? [where] : [])
  )
  list.standingChanged()
}
/** What "I'm wearing it" does, of the list and of the card. */
async function press(slot: OwnSlot): Promise<void> {
  const where = await pieces.wear([{ slot, text: RING }])
  await told(where ? { text: RING, where } : undefined)
}

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-equal-list-'))
  pieces = ownPieces(folder, () => ({ is: 'anyone' }))
  const stand = async () => ({
    key: JSON.stringify(await pieces.texts()),
    owner: null,
    level: null
  })
  const judge = async (text: string): Promise<JudgedCopy> => {
    const same = (await pieces.texts()).find((piece) => sameItem(piece.text, text))
    return { reading: null, standing: await stand(), ...(same && { worn: same.slot }) }
  }
  list = createCopiedList({
    stand: async () => ({ ...(await stand()), why: null }),
    judge,
    build: async () => null,
    valueOf: () => null,
    isBusy: (id) => cards.card()?.id === id && cards.card()?.result === null,
    changed: () => {}
  })
  cards = createCopiedItemDesk({
    judge,
    build: async () => null,
    inEnglish: async (text) => ({ text, missed: [] }),
    wear: async (text) => {
      const where = await pieces.wearWhereFits(text, null)
      await told()
      return where
        ? { is: 'kept', ...where, character: null }
        : { is: 'not-kept', why: 'which-character' }
    },
    taken: list.taken,
    measured: list.measured,
    changed: () => list.noted(cards.card())
  })
  list.watch(true)
})
afterEach(() => {
  cards.clear()
  list.clear()
  rmSync(folder, { recursive: true, force: true })
})

it('keeps one of two equal rings from the list and the other from the card', async () => {
  await pieces.wear([{ slot: 'Ring 2', text: OLD }])
  cards.take(RING)
  await vi.waitFor(() => expect(cards.card()?.result).not.toBeNull())
  await press('Ring 1')
  await vi.waitFor(() => expect(listed()).toEqual([['worn', 'Ring 1']]))

  // The second one is copied twice, and the card offers the other hand.
  await cards.wearing(RING)
  expect(cards.card()?.kept).toMatchObject({ slot: 'Ring 1', already: true })
  await press('Ring 2')
  expect(await worn()).toEqual({ 'Ring 1': 'Twin Loop', 'Ring 2': 'Twin Loop' })
  expect(cards.card()?.kept).toMatchObject({ slot: 'Ring 2', equal: ['Ring 1'] })
  await vi.waitFor(() => expect(listed()).toEqual([['worn', 'Ring 1']]))
  expect(list.state().items[0]?.id).toBe(cards.card()?.id)

  // One undo takes back only the second one, and the list still says that the first is worn.
  await pieces.undo()
  await told()
  expect(await worn()).toEqual({ 'Ring 1': 'Twin Loop', 'Ring 2': 'Old Loop' })
  await vi.waitFor(() => expect(listed()).toEqual([['worn', 'Ring 1']]))
  await vi.waitFor(() => expect(cards.card()?.result).toMatchObject({ answer: 'same' }))
})
