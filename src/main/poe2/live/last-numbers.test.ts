import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Poe2CalculatedStats } from '../../../shared/poe2/engine'
import type { LastOwnNumbers } from '../../../shared/poe2/live'
import { lastNumbersBook, type NumbersOwner } from './last-numbers'

const FILE = 'poe2-last-numbers.json'
const resistance = { value: 75, overCap: null, max: 75 }
const numbers = (life: number): LastOwnNumbers => ({
  status: 'calculated',
  stats: {
    kind: 'calculated-now',
    calculatedNow: true,
    pobVersion: '1',
    phase: {
      level: 90,
      className: 'Witch',
      ascendancy: 'Lich',
      activeSpec: 1,
      activeItemSet: 1,
      activeWeaponSet: 1,
      activeSkillSet: 1,
      activeConfigSet: 1,
      mainSocketGroup: 1,
      mainSkill: 'Comet',
      allocatedNodeCount: 100
    },
    resources: {
      life,
      energyShield: 5000,
      mana: 900,
      spirit: null,
      spiritReserved: null,
      spiritUnreserved: null
    },
    attributes: { str: 1, dex: 1, int: 1, reqStr: 0, reqDex: 0, reqInt: 0 },
    resistances: {
      fire: resistance,
      cold: resistance,
      lightning: resistance,
      chaos: resistance
    },
    defences: {
      totalEhp: 1,
      armour: 1,
      physicalDamageReduction: 1,
      evasion: 1,
      evadeChance: 1,
      physMaxHit: 1,
      fireMaxHit: 1,
      coldMaxHit: 1,
      lightningMaxHit: 1,
      chaosMaxHit: 1
    },
    regeneration: { life: 1, energyShield: 1, mana: 1 },
    offence: {
      damageSource: 'player',
      fullDps: 1,
      combinedDps: 1,
      totalDps: 1,
      totalDotDps: 1,
      fullDotDps: 1,
      averageHit: 1,
      speed: 1,
      critChance: 1,
      critMultiplier: 1,
      hitChance: null,
      skills: [{ name: 'Comet', dps: 1, count: 1 }]
    }
  } satisfies Poe2CalculatedStats,
  ownPieces: 2,
  unread: ['Belt'],
  jewels: [{ slot: 'Jewel 12', lines: ['a line'], what: 'lines' }],
  withoutAscendancy: false,
  progress: 'end'
})
const ANA: NumbersOwner = {
  character: 'Ana Invented',
  build: 'a/2026',
  xml: '<PathOfBuilding2/>',
  pieces: [{ slot: 'Ring 1', text: 'a ring' }]
}

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-last-numbers-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('gives them back after the app closes, and only to the same person', async () => {
  await lastNumbersBook(folder).keep(ANA, 1, numbers(1000))
  await lastNumbersBook(folder).keep(ANA, 2, numbers(900))
  const opened = lastNumbersBook(folder)
  expect(await opened.of(ANA, 1)).toEqual(numbers(1000))
  expect(await opened.of(ANA, 2)).toEqual(numbers(900))
  const others: Partial<NumbersOwner>[] = [
    { character: 'Bia Invented' },
    { build: 'a/2027' },
    { xml: '<PathOfBuilding2 />' },
    { pieces: [{ slot: 'Ring 2', text: 'a ring' }] },
    { pieces: [] }
  ]
  for (const other of others) {
    expect(await opened.of({ ...ANA, ...other }, 1)).toBeNull()
  }
  // Another piece takes the place of what was kept, and nobody's name is in the file.
  await opened.keep({ ...ANA, pieces: [] }, 1, numbers(1))
  expect(await opened.of(ANA, 1)).toBeNull()
  expect(await opened.of(ANA, 2)).toEqual(numbers(900))
  expect(await readFile(path.join(folder, FILE), 'utf8')).not.toContain('Invented')
})

it('takes a missing or damaged file for none, and writes a whole one over it', async () => {
  const file = path.join(folder, FILE)
  expect(await lastNumbersBook(folder).of(ANA, 1)).toBeNull()
  await lastNumbersBook(folder).keep(ANA, 1, numbers(1000))
  const good = await readFile(file, 'utf8')
  const spoiled = [
    '',
    'null',
    good.slice(0, -20),
    good.replace('"version":1', '"version":2'),
    good.replace('"life":1000', '"life":"1000"'),
    good.replace('"life":1000,', ''),
    good.replace('"fire":{"value":75', '"fire":{"value":[]'),
    good.replace('"count":1', '"count":null'),
    good.replace('"unread":["Belt"]', '"unread":["Nowhere"]'),
    good.replace('"progress":"end"', '"progress":"later"')
  ]
  for (const text of spoiled) {
    expect(text).not.toBe(good)
    await writeFile(file, text)
    expect(await lastNumbersBook(folder).of(ANA, 1)).toBeNull()
  }
  await lastNumbersBook(folder).keep(ANA, 1, numbers(1000))
  expect(await readFile(file, 'utf8')).toBe(good)
})

it('leaves nothing behind once it is erased, not even what was being written', async () => {
  const last = lastNumbersBook(folder)
  const kept = last.keep(ANA, 1, numbers(1000))
  await Promise.all([kept, last.forget()])
  expect(await readdir(folder)).toEqual([])
})
