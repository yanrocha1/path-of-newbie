import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { adValues } from './ad-values'
import { linesOfItem } from './copied-lines'
import { isWorse } from './likeness'
import { readTradeStats } from './trade-stats'
import { toDoWithout } from './unsure-filters'
import { valueSearch } from './value-search'

const STATS = readTradeStats(
  readFileSync(
    join(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'),
    'utf8'
  )
)
const waystone = (above: readonly string[], lines: readonly string[]): string =>
  [
    'Item Class: Waystones\nRarity: Rare\nPretend Route\nWaystone (Tier 15)',
    ['Waystone Tier: 15', 'Revives Available: 1 (augmented)', ...above].join('\n'),
    'Item Level: 80',
    lines.join('\n')
  ].join('\n--------\n')
const HEADER = [
  'Item Rarity: +20% (augmented)',
  'Pack Size: +40% (augmented)',
  'Monster Rarity: +12% (augmented)',
  'Monster Effectiveness: +30% (augmented)',
  'Waystone Drop Chance: +100% (augmented)'
]
const HARD = 'Monsters deal 28% of Damage as Extra Cold'
const PACK = '40% increased Pack Size in Map'
const searchOf = (text: string) => valueSearch(linesOfItem(text)!, STATS)!

describe('the value of a waystone by what it shows above its lines', () => {
  it('asks only for its three biggest numbers, and nothing but its base when nothing came', () => {
    const { query, closer, blind, byBase } = searchOf(waystone(HEADER, [HARD]))
    expect(query).toMatchObject({ type: 'Waystone (Tier 15)', stats: [] })
    expect(query.filters.map_filters).toEqual({
      filters: { map_packsize: { min: 38 }, map_magic_monsters: { min: 28 }, map_iir: { min: 19 } }
    })
    expect(closer!.looser).toMatchObject({ type: 'Waystone (Tier 15)', stats: [] })
    expect(closer!.looser.filters).not.toHaveProperty('map_filters')
    expect(closer!.tighter.filters.map_filters).toEqual({
      filters: { map_packsize: { min: 40 }, map_magic_monsters: { min: 30 }, map_iir: { min: 20 } }
    })
    expect([blind, byBase]).toEqual([false, false])
  })

  it('never asks for one of them as a line, also when the text has it as one', () => {
    for (const above of [[], ['Pack Size: +40% (augmented)']]) {
      const { query } = searchOf(waystone(above, [PACK, HARD]))
      expect(query.stats).toEqual([])
      expect(query.filters.map_filters).toEqual({ filters: { map_packsize: { min: 38 } } })
    }
  })

  it('takes one for sale with less of any of them for a worse one, asked for or not', () => {
    const { query, like } = searchOf(waystone(HEADER, [HARD]))
    const all = {
      map_packsize: 40,
      map_magic_monsters: 30,
      map_iir: 20,
      map_rare_monsters: 12,
      map_bonus: 100
    }
    const ad = (less: object) => adValues([], { ...all, ...less })
    expect(isWorse(ad({}), like!, query)).toBe(false)
    expect(isWorse(ad({ map_packsize: 20 }), like!, query)).toBe(true)
    expect(isWorse(ad({ map_bonus: 20 }), like!, query)).toBe(true)
  })

  it('stays asked for when the site calls a search wrong: these were seen working', () => {
    expect(toDoWithout(searchOf(waystone(HEADER, [HARD])).query)).toEqual([])
  })

  it('is not sure of one with a line that has no name on the site', () => {
    expect(searchOf(waystone(HEADER, [HARD, 'Pretend line of 9%'])).blind).toBe(true)
  })
})
