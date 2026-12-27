import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { headOfItem } from '../../../shared/poe2/copied-item'
import type { OwnSlot } from '../../../shared/poe2/live'
import { ownPieces, type WhoPlays } from './own-pieces'
import { readKept } from './piece-piles'

const FILE = 'poe2-own-pieces.json'
const MINUTE = 60_000
let folder: string
let who: WhoPlays
let pieces: ReturnType<typeof ownPieces>

const open = (): void => void (pieces = ownPieces(folder, () => who))
const later = (ms: number): void => void vi.advanceTimersByTime(ms)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'performance'], now: new Date('2026-12-26T12:00:00Z') })
  folder = mkdtempSync(path.join(os.tmpdir(), 'poe2-worn-'))
  who = { is: 'anyone' }
  open()
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(folder, { recursive: true, force: true })
})

const item = (itemClass: string, name: string): string =>
  `Item Class: ${itemClass}\nRarity: Rare\n${name}\nInvented Base\n--------\nItem Level: 12`
const ring = (name: string): string => item('Rings', name)
const charm = (name: string): string => item('Charms', name)
const dagger = (name: string): string => item('Daggers', name)

/** Kept long before, so nothing of it was just said. */
async function keptBefore(worn: Partial<Record<OwnSlot, string>>): Promise<void> {
  await pieces.wear(Object.entries(worn).map(([slot, text]) => ({ slot: slot as OwnSlot, text })))
  later(60 * MINUTE)
}
/** Copied twice in the game. */
async function copy(text: string, compared: string | null = null) {
  later(2_000)
  return pieces.wearWhereFits(text, compared)
}
const worn = async (): Promise<Record<string, string | null>> =>
  Object.fromEntries((await pieces.texts()).map(({ slot, text }) => [slot, headOfItem(text).name]))
const names = async (): Promise<(string | null)[]> => Object.values(await worn()).toSorted()

function orders<T>(all: readonly T[]): T[][] {
  return all.length < 2
    ? [[...all]]
    : all.flatMap((one, at) => orders(all.toSpliced(at, 1)).map((rest) => [one, ...rest]))
}

const RINGS = { 'Ring 1': ring('Old 1'), 'Ring 2': ring('Old 2') }
const CHARMS = {
  'Charm 1': charm('Old 1'),
  'Charm 2': charm('Old 2'),
  'Charm 3': charm('Old 3')
}
const HANDS = { 'Weapon 1': dagger('Old 1'), 'Weapon 2': dagger('Old 2') }

it.each([
  ['two rings', RINGS, [ring('A'), ring('B')]],
  ['three charms', CHARMS, [charm('A'), charm('B'), charm('C')]],
  ['two daggers', HANDS, [dagger('A'), dagger('B')]],
  [
    'a second dagger, with only one kept',
    { 'Weapon 1': dagger('Old 1') },
    [dagger('A'), dagger('B')]
  ]
])('ends with all they wear, copied in any order: %s', async (_what, before, mine) => {
  for (const compared of [null, ...Object.keys(before)]) {
    for (const order of orders(mine)) {
      await pieces.forgetAll()
      await keptBefore(before)
      for (const text of order) {
        // The app is opened again between one and the other.
        open()
        await copy(text, compared)
      }
      expect(await names()).toEqual(mine.map((text) => headOfItem(text).name))
    }
  }
})

it('keeps the ring that was already there and was copied again', async () => {
  await keptBefore({ 'Ring 1': ring('A'), 'Ring 2': ring('Old 2') })
  expect(await copy(ring('A'))).toMatchObject({ slot: 'Ring 1', already: true })
  expect(await copy(ring('B'), 'Ring 1')).toMatchObject({ slot: 'Ring 2', instead: ['Old 2'] })
  expect(await worn()).toEqual({ 'Ring 1': 'A', 'Ring 2': 'B' })
  // Said again, it is the newer of the two.
  await copy(ring('A'))
  await copy(ring('C'), 'Ring 1')
  expect(await worn()).toEqual({ 'Ring 1': 'A', 'Ring 2': 'C' })
})

it('goes by the place it was compared in when nothing was said for a while', async () => {
  await keptBefore(RINGS)
  await copy(ring('A'), 'Ring 2')
  later(11 * MINUTE)
  await copy(ring('B'), 'Ring 2')
  expect(await worn()).toEqual({ 'Ring 1': 'Old 1', 'Ring 2': 'B' })
})

it.each([-24 * 60, -60, -5, 5, 60, 24 * 60])(
  'ends with both rings when the clock of the PC is set %s minutes off between them',
  async (minutes) => {
    for (const compared of ['Ring 1', 'Ring 2', null]) {
      await pieces.forgetAll()
      await keptBefore(RINGS)
      await copy(ring('A'), compared)
      vi.setSystemTime(Date.now() + minutes * MINUTE)
      await copy(ring('B'), compared)
      expect(await names()).toEqual(['A', 'B'])
    }
  }
)

it('goes by the order they were said in when all are in the same instant', async () => {
  await keptBefore(CHARMS)
  for (const name of ['A', 'B', 'C', 'D']) {
    await pieces.wearWhereFits(charm(name), 'Charm 1')
  }
  expect(await names()).toEqual(['B', 'C', 'D'])
})

it('keeps the times of each character apart, and of one the game only then tells of', async () => {
  const known = ['ana', 'rui']
  const play = (key: string): void => void (who = { is: 'character', key, known })
  play('ana')
  await keptBefore(RINGS)
  play('rui')
  await keptBefore(RINGS)
  await copy(ring('Rui A'))
  play('ana')
  await copy(ring('Ana A'))
  play('rui')
  await copy(ring('Rui B'))
  play('ana')
  await copy(ring('Ana B'))
  expect(await names()).toEqual(['Ana A', 'Ana B'])
  play('rui')
  expect(await names()).toEqual(['Rui A', 'Rui B'])

  who = { is: 'character', key: 'build:one', known: [] }
  await keptBefore(RINGS)
  await copy(ring('A'))
  await pieces.adopt('eva', 'one')
  who = { is: 'character', key: 'eva', known: ['eva'] }
  await copy(ring('B'))
  expect(await names()).toEqual(['A', 'B'])
})

it('goes back one step at a time, and forward again to the right end', async () => {
  await keptBefore(RINGS)
  await copy(ring('A'))
  await copy(ring('B'))
  await pieces.undo()
  expect(await worn()).toEqual({ 'Ring 1': 'A', 'Ring 2': 'Old 2' })
  await copy(ring('B'), 'Ring 1')
  expect(await names()).toEqual(['A', 'B'])
  await pieces.undo()
  await pieces.undo()
  expect(await worn()).toEqual({ 'Ring 1': 'Old 1', 'Ring 2': 'Old 2' })
  await copy(ring('B'))
  await copy(ring('A'), 'Ring 1')
  expect(await names()).toEqual(['A', 'B'])
})

it('opens what 0.7.0 kept, and leaves it a file it reads whole', async () => {
  const before = [{ texts: {}, at: 1 }]
  const old = { version: 2, piles: { '': { now: RINGS, before } } }
  writeFileSync(path.join(folder, FILE), JSON.stringify(old))
  open()
  expect(await worn()).toEqual({ 'Ring 1': 'Old 1', 'Ring 2': 'Old 2' })
  await copy(ring('A'))
  const saved = JSON.parse(readFileSync(path.join(folder, FILE), 'utf8'))
  // What 0.7.0 takes from it: the version, the texts and the way back.
  expect(saved.version).toBe(2)
  expect(saved.piles[''].now).toEqual({ ...RINGS, 'Ring 1': ring('A') })
  expect(saved.piles[''].before[0].texts).toEqual(RINGS)
  expect(saved.piles[''].said).toEqual({ 'Ring 1': Date.now() })
  // Times that are not times are left out, and the pieces stay.
  saved.piles[''].said = { 'Ring 1': 'soon', 'Ring 2': null, Pocket: 3 }
  expect(readKept(saved).piles['']).toMatchObject({ now: saved.piles[''].now })
  expect(readKept(saved).piles['']).not.toHaveProperty('said')
})

it('passes a piece to the other place, and gives back what was there', async () => {
  await keptBefore(RINGS)
  await copy(ring('A'))
  const right = (name: string, from: OwnSlot, to: OwnSlot) =>
    pieces.rightPlace({ slot: from, text: ring(name) }, to)
  expect(await right('A', 'Ring 1', 'Ring 2')).toMatchObject({ slot: 'Ring 2', instead: ['Old 2'] })
  expect(await worn()).toEqual({ 'Ring 1': 'Old 1', 'Ring 2': 'A' })
  await right('A', 'Ring 2', 'Ring 1')
  expect(await worn()).toEqual({ 'Ring 1': 'A', 'Ring 2': 'Old 2' })
  // The other one was just said to be worn too: they change places.
  await copy(ring('B'))
  await right('B', 'Ring 2', 'Ring 1')
  expect(await worn()).toEqual({ 'Ring 1': 'B', 'Ring 2': 'A' })
  expect(await right('A', 'Ring 1', 'Ring 2')).toBeNull()
  await pieces.undo()
  expect(await worn()).toEqual({ 'Ring 1': 'A', 'Ring 2': 'Old 2' })
  await pieces.undo()
  expect(await worn()).toEqual({ 'Ring 1': 'Old 1', 'Ring 2': 'Old 2' })
})

/** Always the same numbers, so that one that fails can be seen again. */
function drawn(seed: number): (below: number) => number {
  let state = seed
  return (below) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return Math.floor((state / 2_147_483_648) * below)
  }
}
const SETS = [
  ['Daggers', 'Daggers'],
  ['One Hand Maces', 'One Hand Axes'],
  ['Daggers', 'Shields'],
  ['One Hand Maces', 'Sceptres'],
  ['Wands', 'Foci'],
  ['Bows', 'Quivers'],
  ['Quarterstaves'],
  ['Daggers']
]

it('ends with all they wear after any sequence', async () => {
  const draw = drawn(71)
  const mixed = <T>(all: readonly T[]): T[] =>
    all
      .map((one) => [draw(1e6), one] as const)
      .toSorted((a, b) => a[0] - b[0])
      .map(([, one]) => one)
  const outfit = (tag: string): Partial<Record<OwnSlot, string>> => {
    const [main, other] = SETS[draw(SETS.length)]!
    return {
      'Weapon 1': item(main!, `${tag} main`),
      ...(other && { 'Weapon 2': item(other, `${tag} off`) }),
      ...Object.fromEntries([1, 2].map((n) => [`Ring ${n}`, ring(`${tag} ring ${n}`)])),
      ...Object.fromEntries([1, 2, 3].map((n) => [`Charm ${n}`, charm(`${tag} charm ${n}`)]))
    }
  }
  for (let round = 0; round < 250; round += 1) {
    const before = outfit(`Old ${round}`)
    // Some of what they wear is what they wore.
    const mine = Object.fromEntries(
      Object.entries(outfit(`New ${round}`)).map(([slot, text]) => {
        const old = before[slot as OwnSlot]
        const isHand = slot.startsWith('Weapon')
        return [slot, !isHand && old && draw(4) === 0 ? old : text]
      })
    )
    await keptBefore(before)
    const some = mixed(Object.values(mine))
    // A few are copied more than once, or taken back and copied again.
    for (const text of mixed([...some, ...some.slice(0, draw(4))])) {
      if (draw(5) === 0) {
        open()
      }
      const kind = headOfItem(text).kind
      const there = (await pieces.texts()).filter((one) => headOfItem(one.text).kind === kind)
      const done = await copy(text, there[draw(there.length + 1)]?.slot ?? null)
      if (!done?.already && draw(6) === 0) {
        await pieces.undo()
        await copy(text, null)
      }
    }
    const now = (await pieces.texts()).map(({ text }) => headOfItem(text).name)
    const all = Object.values(mine).map((text) => headOfItem(text!).name)
    expect(now, `round ${round}`).toEqual(expect.arrayContaining(all))
  }
})
