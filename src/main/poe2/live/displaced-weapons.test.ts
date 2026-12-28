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

it('passes both hands to the other set in one change, or none of them', async () => {
  const mace = item('One Hand Maces', 'Old Mace')
  const shield = item('Shields', 'Old Shield')
  await pieces.wear([
    { slot: 'Weapon 1', text: mace },
    { slot: 'Weapon 2', text: shield }
  ])
  const there = [
    { slot: 'Weapon 1', text: mace, to: 'Weapon 1 Swap' },
    { slot: 'Weapon 2', text: shield, to: 'Weapon 2 Swap' }
  ] as const
  const back = there.map(({ slot, text, to }) => ({ slot: to, text, to: slot }))
  const [first, second] = [
    { 'Weapon 1': 'Old Mace', 'Weapon 2': 'Old Shield' },
    { 'Weapon 1 Swap': 'Old Mace', 'Weapon 2 Swap': 'Old Shield' }
  ]
  expect(await pieces.passWeapons(there)).toBe(true)
  expect(await worn()).toEqual(second)
  expect(await pieces.passWeapons(back)).toBe(true)
  expect(await worn()).toEqual(first)
  await pieces.undo()
  expect(await worn()).toEqual(second)
  await pieces.undo()
  expect(await worn()).toEqual(first)
  await pieces.wear([{ slot: 'Weapon 2 Swap', text: dagger }])
  expect(await pieces.passWeapons(there)).toBe(false)
  expect(await worn()).toEqual({ ...first, 'Weapon 2 Swap': 'New Dagger' })
})

it('lets two weapons take the place of each other', async () => {
  await pieces.wear([
    { slot: 'Weapon 1', text: dagger },
    { slot: 'Weapon 1 Swap', text: staff }
  ])
  await pieces.passWeapons([
    { slot: 'Weapon 1', text: dagger, to: 'Weapon 1 Swap' },
    { slot: 'Weapon 1 Swap', text: staff, to: 'Weapon 1' }
  ])
  expect(await worn()).toEqual({ 'Weapon 1': 'Old Staff', 'Weapon 1 Swap': 'New Dagger' })
})
