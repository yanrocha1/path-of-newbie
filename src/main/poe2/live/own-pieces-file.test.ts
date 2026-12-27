import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { ownPieces, type WhoPlays } from './own-pieces'

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

const item = (itemClass: string, head: string): string =>
  `Item Class: ${itemClass}\r\nRarity: ${head}\r\n--------\r\nItem Level: 12`

const NOW = {
  'Weapon 1': item('Bows', 'Magic\r\nHeavy Crude Bow of the Fox'),
  Helmet: item('Helmets', 'Rare\r\nInvented Veil\r\nIron Crown'),
  Gloves: item('Gloves', 'Rare\r\nStitched Gloves'),
  Belt: item('Belts', 'Unique\r\nHeadhunter\r\nHeavy Belt'),
  Boots: item('Boots', 'Normal\r\nStraw Sandals')
}
/** Of nobody: the app of these tests follows no game. */
const NOBODY = ''

it.each([
  ['0.4', { version: 1, now: NOW, before: [{}] }],
  ['0.5', { version: 2, piles: { [NOBODY]: { now: NOW, before: [{ texts: {}, at: 1 }] } } }]
])('tells the base of what version %s kept, with nothing to copy again', async (_, saved) => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-kept-'))
  folders.push(folder)
  writeFileSync(path.join(folder, 'poe2-own-pieces.json'), JSON.stringify(saved))
  const { worn } = await ownPieces(folder, () => ({ is: 'anyone' })).state()
  expect(worn.map(({ slot, text }) => [slot, text])).toEqual(
    (['Weapon 1', 'Helmet', 'Gloves', 'Boots', 'Belt'] as const).map((slot) => [slot, NOW[slot]])
  )
  expect(worn).toMatchObject([
    {
      slot: 'Weapon 1',
      name: 'Heavy Crude Bow of the Fox',
      base: null,
      kind: 'bow',
      rarity: 'magic'
    },
    { slot: 'Helmet', name: 'Invented Veil', base: 'Iron Crown', kind: 'helmet', rarity: 'rare' },
    { slot: 'Gloves', name: 'Stitched Gloves', base: null, kind: 'gloves', rarity: 'rare' },
    { slot: 'Boots', name: 'Straw Sandals', base: null, kind: 'boots', rarity: 'normal' },
    { slot: 'Belt', name: 'Headhunter', base: 'Heavy Belt', kind: 'belt', rarity: 'unique' }
  ])
})

it('leaves the piece with who was in play when it was asked, however long the disk takes', async () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-kept-'))
  folders.push(folder)
  const known = ['ana', 'rui']
  let who: WhoPlays = { is: 'character', key: 'ana', known }
  const pieces = ownPieces(folder, () => who)
  const asked = pieces.wearWhereFits(NOW.Helmet, null)
  who = { is: 'character', key: 'rui', known }
  expect(await asked).toMatchObject({ slot: 'Helmet' })
  expect(await pieces.textsOf('rui')).toEqual([])
  expect(await pieces.textsOf('ana')).toMatchObject([{ slot: 'Helmet' }])
})
