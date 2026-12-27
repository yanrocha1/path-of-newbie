import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { adValues } from './ad-values'
import { linesOfItem } from './copied-lines'
import { isWorse } from './likeness'
import { readTradeStats } from './trade-stats'
import { toDoWithout, withoutRefused } from './unsure-filters'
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
  'Waystone Drop Chance: +100% (augmented)'
]
const HARD = 'Monsters deal 28% of Damage as Extra Cold'
const PACK = '40% increased Pack Size in Map'
const searchOf = (text: string) => valueSearch(linesOfItem(text)!, STATS)!

describe('the value of a waystone by what it shows above its lines', () => {
  it('asks the filters of the site for a little less than it has, and for all of it from a closer look', () => {
    const { query, closer, blind, byBase } = searchOf(waystone(HEADER, [HARD]))
    expect(query).toMatchObject({ type: 'Waystone (Tier 15)', stats: [] })
    expect(query.filters.map_filters).toEqual({
      filters: { map_packsize: { min: 34 }, map_iir: { min: 17 }, map_bonus: { min: 85 } }
    })
    expect(closer!.tighter.filters.map_filters!.filters.map_packsize).toEqual({ min: 40 })
    // Nobody saw the site take these yet.
    expect([blind, byBase]).toEqual([true, false])
  })

  it('never asks for one of them as a line, also when the text has it as one', () => {
    for (const above of [[], ['Pack Size: +40% (augmented)']]) {
      const { query } = searchOf(waystone(above, [PACK, HARD]))
      expect(query.stats).toEqual([])
      expect(query.filters.map_filters).toEqual({ filters: { map_packsize: { min: 34 } } })
    }
  })

  it('takes one for sale with less of them for a worse one', () => {
    const { query, like } = searchOf(waystone(HEADER, [HARD]))
    const ad = (pack: number) => adValues([], { map_packsize: pack, map_iir: 20, map_bonus: 100 })
    expect(isWorse(ad(40), like!, query)).toBe(false)
    expect(isWorse(ad(20), like!, query)).toBe(true)
  })

  it('does without them once the site calls the search wrong', () => {
    const search = searchOf(waystone(HEADER, [HARD]))
    const refused = new Set(toDoWithout(search.query))
    const after = withoutRefused(search, refused)!
    for (const query of [after.query, after.closer!.looser, after.closer!.tighter]) {
      expect(query.filters).not.toHaveProperty('map_filters')
    }
    expect(after.query.type).toBe('Waystone (Tier 15)')
  })
})
