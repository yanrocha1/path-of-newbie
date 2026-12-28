import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { linesOfItem } from './copied-lines'
import { readTradeStats } from './trade-stats'
import { readUniqueRolls, uniqueKey } from './unique-rolls'
import { uniqueSearch } from './unique-search'

const DATA = resolve(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data')
const STATS = readTradeStats(readFileSync(join(DATA, 'TradeSiteStats.lua'), 'utf8'))
const UNIQUES = readUniqueRolls(
  readdirSync(join(DATA, 'Uniques'))
    .filter((name) => name.endsWith('.lua'))
    .map((name) => readFileSync(join(DATA, 'Uniques', name), 'utf8'))
)
const search = (itemClass: string, name: string, base: string, ...mods: string[]) =>
  uniqueSearch(
    linesOfItem(
      `Item Class: ${itemClass}\nRarity: Unique\n${name}\n${base}\n--------\nItem Level: 80\n--------\n${mods.join('\n')}`
    )!,
    STATS,
    UNIQUES
  )
const leasts = (found: ReturnType<typeof search>): readonly (number | undefined)[] =>
  (found?.query.stats ?? []).flatMap(({ filters }) =>
    filters.map((one) => (one as { value?: { min: number } }).value?.min)
  )

describe('the search for a unique', () => {
  it('asks for the best of it whole, near what it has of the rest, and nothing of what every one of them has', () => {
    const found = search(
      'Rings',
      'Andvarius',
      'Gold Ring',
      '15% increased Rarity of Items found (implicit)',
      '66% increased Rarity of Items found',
      '+10 to Dexterity',
      '-20% to all Elemental Resistances',
      'Pretend words that tell a tale'
    )
    expect(found?.query).toMatchObject({ name: 'Andvarius', type: 'Gold Ring' })
    expect(leasts(found)).toEqual([66])
    expect(found?.blind).toBe(false)
  })

  it('never asks for less than the lowest there is, nor makes up how far an old one varied', () => {
    const ring = (rarity: number) =>
      leasts(
        search('Rings', 'Andvarius', 'Gold Ring', `${rarity}% increased Rarity of Items found`)
      )
    expect(ring(51)).toEqual([50])
    expect(ring(40)).toEqual([40])
    expect(ring(80)).toEqual([80])
    expect(ring(60)).toEqual([55])
  })

  it('asks for something of a mod that also goes below zero', () => {
    const varies = readUniqueRolls(['[[\nPretend Coin\nGold Ring\n+(-20-20) to Dexterity\n]]'])
    const text =
      'Item Class: Rings\nRarity: Unique\nPretend Coin\nGold Ring\n--------\n+2 to Dexterity'
    expect(leasts(uniqueSearch(linesOfItem(text)!, STATS, varies))).toEqual([1])
  })

  it('goes by what drops today, and by which of its forms it is', () => {
    const forms = UNIQUES.get(uniqueKey('Byrnabas', 'Wide Belt'))!
    expect(forms.get('# life regeneration per second')?.rolls).toEqual([{ low: 7, high: 12 }])
    expect(forms.has('storm skills have # to limit')).toBe(false)
    const found = search(
      'Belts',
      'Byrnabas',
      'Wide Belt',
      '+60 to maximum Mana',
      '+40% to Cold Resistance',
      '12 Life Regeneration per second',
      'Cannot be Chilled',
      'Storm Skills have +1 to Limit'
    )
    expect(leasts(found).toSorted()).toEqual([12, 40, 60, undefined])
    expect(found?.blind).toBe(false)
  })

  it('goes by those as corrupted, or as whole, as it is', () => {
    const corrupted = (...after: string[]) =>
      search('Belts', 'Headhunter', 'Heavy Belt', '+52 to maximum Life', '--------', ...after)
        ?.query.filters.misc_filters
    expect(corrupted()).toEqual({ filters: { corrupted: { option: 'false' } } })
    expect(corrupted('Corrupted')).toEqual({ filters: { corrupted: { option: 'true' } } })
    expect(corrupted('Twice Corrupted')).toEqual({ filters: { corrupted: { option: 'true' } } })
  })

  it('made again with runes has the same mods, and is looked for by its own base', () => {
    const found = search(
      'Helmets',
      'Crown of Eyes',
      'Runemastered Vermeil Circlet',
      '120% increased Energy Shield',
      '+180 to Accuracy Rating',
      '+13 to all Attributes'
    )
    expect(found).toMatchObject({ blind: false, query: { type: 'Runemastered Vermeil Circlet' } })
    expect(new Set(leasts(found))).toEqual(new Set([12, 110, 168]))
  })

  it('says it is not sure when a part of what varies could not be read', () => {
    const found = search(
      'Belts',
      'Byrnabas',
      'Wide Belt',
      '+60 to maximum Mana',
      '40% de Resistência'
    )
    expect(found).toMatchObject({ blind: true, isUnread: true })
  })

  it('is none for what does not vary, or is not known', () => {
    const life = '2% increased Maximum Life per socketed Grand Spectrum'
    expect(search('Jewels', 'Grand Spectrum', 'Ruby', life)).toBeNull()
    expect(search('Rings', 'Pretend', 'Gold Ring', '+5 to maximum Life')).toBeNull()
  })
})
