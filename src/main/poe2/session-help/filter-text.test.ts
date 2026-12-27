import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { basesIn, baseListReader } from './base-list'
import { doubtsIn, sureBlock } from './filter-rules'
import { filterText as filterOf, isOurs, simpleFilter } from './filter-text'
import { wantedPieces, type PieceStatuses } from './wanted-pieces'
import { worthTheVendors } from './vendor-look'
import path from 'node:path'

const bases = await baseListReader(path.resolve('resources/pob-engine/pob'))()
const filterText = (wanted: Parameters<typeof filterOf>[0], under: string | null): string =>
  filterOf(wanted, under, bases)
const goal = (name: string, base: string, rarity = 'RARE') => ({ name, base, rarity, lines: [] })
const build = {
  sets: {
    items: [
      {
        id: '1',
        slots: {
          'Weapon 1': goal('Dawn Song', 'Warden Bow'),
          'Body Armour': goal('Dawn Coat', 'Rusted Cuirass'),
          Belt: goal('Pretend Unique', 'Rawhide Belt', 'UNIQUE'),
          Amulet: goal('Ours', 'No Such Amulet')
        }
      }
    ]
  }
} as unknown as Poe2Build
const bow = (base: string): string =>
  `Item Class: Bows\nRarity: Rare\nMy Song\n${base}\n--------\nItem Level: 30`
const wanted = (level: number | null, worn: string | null = null, statuses: PieceStatuses = {}) =>
  wantedPieces({
    build,
    itemSetId: '1',
    level,
    worn: worn ? [{ slot: 'Weapon 1', text: worn }] : [],
    statuses,
    bases
  })
const places = (of: ReturnType<typeof wanted>): string[] => of.map(({ slot }) => slot)

it('writes the build first and leaves the filter of the person as it was, letter by letter', () => {
  const theirs = 'Hide\n  BaseType == "Crude Bow" # mine\r\n\tContinue\nShow'
  const text = filterText(wanted(30), theirs)
  const at = text.indexOf(theirs)
  expect(at).toBeGreaterThan(0)
  const ours = text.slice(0, at)
  expect(ours).toContain('BaseType == "Rusted Cuirass" "Warden Bow"')
  expect(ours).toMatch(/Rarity Unique\r\n {4}BaseType == "Rawhide Belt"/)
  // Level 30 counts as 28, and a bow of 22 or later is worth a look.
  const [, bows = ''] =
    /Class == "Bows"\r\n {4}Rarity Magic Rare\r\n {4}BaseType == (.+)\r\n {4}SetFont/.exec(ours) ??
    []
  const named = [...bows.matchAll(/"([^"]+)"/g)].map(([, name]) => bases.get(name!))
  expect(Math.min(...named.map((base) => base!.level))).toBe(22)
  expect(named.every((base) => base!.itemClass === 'Bows')).toBe(true)
  // The build has an armour there: robes and leather stay quiet.
  const [, bodies = ''] =
    /Class == "Body Armours"\r\n.+\r\n {4}BaseType == (.+)\r\n/.exec(ours) ?? []
  expect(bodies).not.toBe('')
  for (const [, name] of bodies.matchAll(/"([^"]+)"/g)) {
    expect(bases.get(name!)?.defence).toEqual({ armour: true, evasion: false, es: false })
  }
  // The game refuses the whole file for one name it does not know.
  expect(text).not.toContain('No Such Amulet')
  expect(text).not.toContain('Hide\r\n')
})

it('hides nothing in the simple filter', () => {
  expect(simpleFilter(bases)).not.toMatch(/Hide|Minimal/)
})

it('knows its own file, and no longer after one letter of it changed', () => {
  const text = filterText(wanted(30), null)
  expect(isOurs(text)).toBe(true)
  expect(isOurs(text.replace('SetFontSize 45', 'SetFontSize 44'))).toBe(false)
  expect(isOurs(`${text}\r\nShow`)).toBe(false)
  expect(isOurs('# path-of-newbie\r\nShow')).toBe(false)
  expect(isOurs('Show')).toBe(false)
})

it('stops looking for a piece that is good, until the level leaves its base behind', () => {
  expect(places(wanted(14, bow('Warden Bow'), { 'Weapon 1': 'wishes' }))).toContain('Weapon 1')
  const good = { 'Weapon 1': 'good' } as const
  expect(places(wanted(14, bow('Warden Bow'), good))).not.toContain('Weapon 1')
  expect(places(wanted(30, bow('Warden Bow'), good))).toContain('Weapon 1')
})

it('changes once in four levels, not at each', () => {
  const at = (level: number): string => filterText(wanted(level), null)
  expect(new Set([28, 29, 30, 31].map(at)).size).toBe(1)
  expect(at(32)).not.toBe(at(28 - 8))
})

it('without a level looks only for the bases of the build', () => {
  expect(wanted(null).every(({ likeFrom, slot }) => likeFrom === null || slot === 'Belt')).toBe(
    true
  )
  expect(places(wanted(null))).toEqual(['Weapon 1', 'Body Armour', 'Belt'])
})

it('reads the engine list by the names of the game, without what never falls', () => {
  const one = (name: string, more = ''): string =>
    `\nitemBases["Metadata/${name}"] = {\n\tname = "${name}",\n\ttype = "Shield",\n${more}}`
  expect(basesIn(one('Odd One'))).toEqual([])
  expect([...bases.keys()].some((name) => /^Rune(forged|mastered) /.test(name))).toBe(false)
  expect(bases.get('Lesser Life Flask')).toMatchObject({ itemClass: 'Life Flasks', level: 0 })
  expect(bases.get('Warden Bow')).toMatchObject({ itemClass: 'Bows', level: 11 })
  expect(bases.size).toBeGreaterThan(900)
})

it('sends to the vendors only for a much better base, and not before four levels', () => {
  const look = (since: number, level: number, worn: string | null = null) =>
    worthTheVendors({
      wanted: wanted(level, worn),
      worn: worn ? [{ slot: 'Weapon 1', text: worn }] : [],
      bases,
      since,
      level
    })
  expect(look(12, 15)).toEqual([])
  expect(look(12, 16)).toEqual(['Weapon 1', 'Body Armour'])
  // The bow of 28 is hardly better than the one of 22.
  expect(look(24, 28)).not.toContain('Weapon 1')
  expect(look(24, 28, bow('Crude Bow'))).toContain('Weapon 1')
})

it('leaves out what the game might not know, and never writes a block that fits everything', () => {
  const knows = (name: string): boolean => name === 'Warden Bow'
  const bow = 'BaseType == "Warden Bow"'
  expect(sureBlock([bow], ['SetFontSize 45'], knows)).toBe(
    `Show\r\n    ${bow}\r\n    SetFontSize 45`
  )
  for (const doubt of [
    'BaseType == "Warden Bow" "No Such Bow"',
    'BaseType "Warden Bow"',
    'BaseType == ',
    'Class == "Flails"',
    'Class == "Bow"',
    'Rarity Epic',
    'DropLevel >= 22',
    'AreaLevel >= 1000',
    'constructor'
  ]) {
    expect(sureBlock([bow, doubt], ['SetFontSize 45'], knows)).toBeNull()
  }
  expect(sureBlock([], ['SetFontSize 45'], knows)).toBeNull()
  for (const doubt of [
    'SetFontSize 46',
    'SetTextColor 1 2 3',
    'SetTextColor 1 2 3 256',
    'PlayAlertSound 17 100',
    'PlayEffect Gold',
    'PlayEffect Red Always',
    'MinimapIcon 3 Red Star',
    'MinimapIcon 1 Red Heart',
    'PlaySound 1',
    'Continue',
    'Hide'
  ]) {
    expect(sureBlock([bow], ['SetFontSize 45', doubt], knows)).toBe(
      sureBlock([bow], ['SetFontSize 45'], knows)
    )
    expect(doubtsIn(`Show\r\n    ${bow}\r\n    ${doubt}`, knows)).not.toEqual([])
  }
  expect(doubtsIn('Show\r\n    SetFontSize 45', knows)).toEqual(['Show'])
  expect(doubtsIn(`Show\r\n    ${bow}\r\n    SetFontSize 45`, knows)).toEqual([])
})
