import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { ownPieces } from './own-pieces'

let folder: string
let pieces: ReturnType<typeof ownPieces>
const open = (): void => void (pieces = ownPieces(folder, () => ({ is: 'anyone' })))
beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-displaced-'))
  open()
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const item = (itemClass: string, name: string): string =>
  `Item Class: ${itemClass}\nRarity: Rare\n${name}\nInvented Base\n--------\nItem Level: 12`
const staff = item('Quarterstaves', 'Old Staff')
const dagger = item('Daggers', 'New Dagger')
const worn = async () =>
  Object.fromEntries((await pieces.state()).worn.map(({ slot, name }) => [slot, name]))
const displaced = async () => (await pieces.state()).displaced?.map(({ name }) => name)

it('knows, also after the app closes, the weapon another took the place of', async () => {
  await pieces.wear([{ slot: 'Weapon 1', text: staff }])
  await pieces.wear([{ slot: 'Weapon 1', text: dagger }])
  open()
  expect(await displaced()).toEqual(['Old Staff'])
  // Put in the other set, it is one of those worn.
  await pieces.wear([{ slot: 'Weapon 1 Swap', text: staff }])
  expect(await displaced()).toEqual([])
  expect(await worn()).toEqual({ 'Weapon 1': 'New Dagger', 'Weapon 1 Swap': 'Old Staff' })
})

it('does not bring up a weapon only taken off, nor a piece that is no weapon', async () => {
  await pieces.wear([
    { slot: 'Weapon 1', text: staff },
    { slot: 'Helmet', text: item('Helmets', 'Old Hood') }
  ])
  await pieces.wear([{ slot: 'Helmet', text: item('Helmets', 'New Hood') }])
  await pieces.takeOff(['Weapon 1'])
  expect(await displaced()).toEqual([])
})

it('passes a weapon alone to the other set and back, and never over another', async () => {
  await pieces.wear([{ slot: 'Weapon 1', text: dagger }])
  await pieces.wear([{ slot: 'Weapon 1', text: staff }])
  await pieces.rightPlace({ slot: 'Weapon 1', text: staff }, 'Weapon 1 Swap', true)
  // The older one is asked about, not put back by itself.
  expect(await worn()).toEqual({ 'Weapon 1 Swap': 'Old Staff' })
  await pieces.rightPlace({ slot: 'Weapon 1 Swap', text: staff }, 'Weapon 1', true)
  expect(await worn()).toEqual({ 'Weapon 1': 'Old Staff' })
  await pieces.wear([{ slot: 'Weapon 1 Swap', text: dagger }])
  await pieces.rightPlace({ slot: 'Weapon 1', text: staff }, 'Weapon 1 Swap', true)
  expect(await worn()).toEqual({ 'Weapon 1': 'Old Staff', 'Weapon 1 Swap': 'New Dagger' })
})
