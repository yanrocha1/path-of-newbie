import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import names from '../build/game-names.json'
import { familyOf, uncutOf } from '.'

/** By name, every tier Path of Building gives it: some names are of two gems. */
const TIERS = new Map<string, Set<number>>()
const lua = readFileSync(
  path.join(__dirname, '../../../../resources/pob-engine/pob/src/Data/Gems.lua'),
  'utf8'
)
for (const [, name = '', tier] of lua.matchAll(
  /^\t\tname = "([^"]+)",$[\s\S]*?^\t\tTier = (\d+),$/gm
)) {
  TIERS.set(name, (TIERS.get(name) ?? new Set()).add(Number(tier)))
}

describe('the uncut gem each gem needs', () => {
  it.each([
    ['Blade Vortex', 'skill', 11],
    ['Bursting Plague', 'support', 2],
    ['Deliberation', 'support', 3],
    ['Rapid Attacks II', 'support', 4],
    ['Herald of Thunder', 'spirit', 4],
    // An item gives another gem of the same name.
    ['Spark', 'skill', 1]
  ])('is the one of the game for %s', (name, kind, level) => {
    expect(uncutOf(name)).toEqual({ kind, level })
  })

  it('is right or not said for every gem a guide can name', () => {
    expect(TIERS.size).toBeGreaterThan(1200)
    for (const name of new Set([...names.gems, ...TIERS.keys()])) {
      const level = uncutOf(name)?.level ?? null
      const best = Math.max(0, ...(TIERS.get(name) ?? []))
      expect([name, level]).toEqual([name, best || null])
    }
  })
})

describe('the family of a support', () => {
  it('goes by level, with those no uncut gem gives last and without one', () => {
    expect(familyOf('Rapid Attacks II')).toEqual([
      { name: 'Rapid Attacks I', level: 1 },
      { name: 'Rapid Attacks II', level: 4 },
      { name: 'Frantic Rapid Attacks', level: null },
      { name: "Rigwald's Ferocity", level: null }
    ])
  })

  it('is not said of one that is alone, nor of a skill', () => {
    expect(familyOf('Deliberation')).toEqual([])
    expect(familyOf('Blade Vortex')).toEqual([])
  })
})
