import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import {
  readBaseFacts,
  readTradeStats,
  searchOfItem,
  type ValueSearch
} from '../../../shared/poe2/trade'
import { itemInEnglish } from '../item-language'

const DATA = resolve(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data')
const STATS = readTradeStats(readFileSync(resolve(DATA, 'TradeSiteStats.lua'), 'utf8'))
const BASES = readBaseFacts(
  readdirSync(resolve(DATA, 'Bases')).map((name) =>
    readFileSync(resolve(DATA, 'Bases', name), 'utf8')
  )
)
const searchOf = (text: string, missed: readonly string[] = []): Promise<ValueSearch | null> =>
  searchOfItem(
    text,
    { stats: async () => STATS, uniques: async () => new Map(), bases: async () => BASES },
    missed
  )
const piece = (itemClass: string, base: string, ...lines: readonly string[]): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    'Pretend Grip',
    base,
    '--------',
    'Item Level: 82',
    '--------',
    ...lines
  ].join('\n')

// The game writes one and many in two ways, and Path of Building only one of them.
it.each([
  ['Belts', 'Heavy Belt', 'Has 1 Charm Slot'],
  ['Belts', 'Heavy Belt', 'Has 2 Charm Slots'],
  ['Belts', 'Golden Obi', 'Has 3 Charm Slots'],
  ['Rings', 'Penumbra Ring', '-2 Suffix Modifiers allowed'],
  ['Rings', 'Dusk Ring', '+1 Prefix Modifiers allowed'],
  ['Crossbows', 'Twin Crossbow', 'Rain Skills fire 2 additional Projectiles'],
  ['Crossbows', 'Piercing Crossbow', 'Bolts Pierce 2 additional targets'],
  ['Quarterstaves', 'Aeonic Quarterstaff', 'You can apply 2 additional Curses']
])('knows that every one of the %s has it: %s, %s', async (itemClass, base, line) => {
  const text = piece(itemClass, base, `${line} (implicit)`, '--------', '+90 to maximum Life')
  expect((await searchOf(text))?.apart).toBeUndefined()
})

it.each([1, 2, 3])('knows a belt with %i places for charms in Portuguese', async (many) => {
  const { text, missed } = await itemInEnglish(
    [
      'Classe do Item: Cintos',
      'Raridade: Raro',
      'Laço Inventado',
      'Cinto Pesado',
      '--------',
      'Nível do Item: 82',
      '--------',
      `Tem ${many} ${many === 1 ? 'espaço' : 'espaços'} de patuá (implicit)`,
      '--------',
      '+90 de Vida máxima'
    ].join('\n')
  )
  expect(text).toContain('Heavy Belt')
  expect(text).toContain(`Has ${many} Charm Slot`)
  expect((await searchOf(text, missed))?.apart).toBeUndefined()
})

it('still tells of what no other of its base has', async () => {
  const text = piece(
    'Rings',
    'Dusk Ring',
    'Has 2 Charm Slots (implicit)',
    '--------',
    '+90 to maximum Life'
  )
  expect((await searchOf(text))?.apart).toEqual([{ is: 'line', text: 'Has 2 Charm Slots' }])
})

const HEART = 'explicit.stat_309313137'
it.each([
  ['Body Armours', 'Zenith Vestments'],
  ['Amulets', 'Crimson Amulet'],
  ['Belts', 'Heavy Belt'],
  ['Boots', 'Cinched Boots']
])('asks for the skill a mod gives in %s copied without details', async (itemClass, base) => {
  const plain = await searchOf(
    piece(itemClass, base, '+90 to maximum Life', 'Grants Skill: Heart of Ice')
  )
  const detailed = await searchOf(
    piece(
      itemClass,
      base,
      '{ Prefix Modifier "Virile" (Tier: 6) — Life }',
      '+90(85-99) to maximum Life',
      '{ Suffix Modifier "of Blood" (Tier: 1) }',
      'Grants Skill: Heart of Ice'
    )
  )
  for (const search of [plain, detailed]) {
    expect(JSON.stringify(search?.query)).toContain(HEART)
    expect(search?.apart).toBeUndefined()
  }
})

it('asks for it in Portuguese too', async () => {
  const { text, missed } = await itemInEnglish(
    [
      'Classe do Item: Cintos',
      'Raridade: Raro',
      'Laço Inventado',
      'Cinto Pesado',
      '--------',
      'Nível do Item: 82',
      '--------',
      '+90 de Vida máxima',
      'Concede Habilidade: Coração de Gelo'
    ].join('\n')
  )
  const search = await searchOf(text, missed)
  expect(JSON.stringify(search?.query)).toContain(HEART)
  expect(search?.apart).toBeUndefined()
})

it('does not ask for the skill that comes with the base', async () => {
  const text = piece(
    'Shields',
    'Blacksteel Tower Shield',
    'Grants Skill: Raise Shield',
    '--------',
    '+90 to maximum Life'
  )
  const search = await searchOf(text)
  expect(JSON.stringify(search?.query.stats)).toContain('stat_3299347043')
  expect(search?.apart).toBeUndefined()
})
it('asks for one more place for charms by the name the site has for it', async () => {
  const text = piece('Belts', 'Heavy Belt', '+90 to maximum Life', '+1 Charm Slot')
  const search = await searchOf(text)
  expect(JSON.stringify(search?.query)).toContain('explicit.stat_554899692')
  expect(search?.blind).toBe(false)
})
