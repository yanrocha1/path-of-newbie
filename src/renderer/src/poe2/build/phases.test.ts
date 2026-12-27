import { describe, expect, it } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { shownDamageOf, shownNumbers } from './calculated'
import {
  engineSelection,
  phaseAtLevel,
  phaseShown,
  phasesOf
} from '../../../../shared/poe2/build/phases'

type Titles = { trees: string[]; skills: string[]; items: string[]; configs?: string[] }

function buildWith(titles: Titles, active = { tree: 1, skill: '1', item: '1' }): Poe2Build {
  const sets = (list: string[]) => list.map((title, index) => ({ id: String(index + 1), title }))
  return {
    source: { kind: 'code', importedAt: 'invented' },
    character: { className: 'Witch', ascendancy: 'Lich', level: 24, mainSocketGroup: 2 },
    sets: {
      trees: titles.trees.map((title, index) => ({ index: index + 1, title })),
      skills: sets(titles.skills).map((set) => ({ ...set, groups: [] })),
      items: sets(titles.items).map((set) => ({ ...set, weaponSet: 1, slots: {} })),
      configs: sets(titles.configs ?? ['Default']),
      activeTreeIndex: active.tree,
      activeSkillSetId: active.skill,
      activeItemSetId: active.item,
      activeConfigSetId: '1'
    }
  } as unknown as Poe2Build
}

/** The way a real build file names its sets. */
const LICH = buildWith(
  {
    trees: ['Nv 24 - agora', 'Nv 28 - Lich', 'Nv 62 - fim da campanha', 'Endgame Nv 90 - guia'],
    skills: ['Endgame (guia)', 'Nv 24 - agora', 'Nv 28 - Lich', 'Nv 62 - fim da campanha'],
    items: ['Endgame - itens', 'Nv 24-62 - itens de hoje'],
    configs: ['Endgame (Pinnacle)', 'Nv 24 (chefe)', 'Nv 28 (chefe)', 'Nv 62 (chefe)']
  },
  { tree: 1, skill: '2', item: '2' }
)

describe('phasesOf', () => {
  it('knows where each stage of the game’s planner ends, and calculates it there', () => {
    const titles = ['Level 1-23', 'Level 24-100']
    const plan = {
      points: [],
      starts: [],
      notes: [],
      unknown: { points: 0, gems: 0, items: 0 },
      leftOut: { points: 0, gems: 0, items: 0 },
      apart: 0,
      attributesUnsaid: 0,
      classKnown: true,
      ascendancy: 'known'
    } as const
    const build: Poe2Build = {
      ...buildWith(
        { trees: titles, skills: titles, items: titles },
        { tree: 2, skill: '2', item: '2' }
      ),
      source: { kind: 'planner', importedAt: 'invented', fileName: 'a.build', plan }
    }
    const [first] = phasesOf(build)
    expect(first).toMatchObject({ level: 1, until: 23 })
    expect(first && engineSelection(build, first.selection).level).toBe(23)
  })

  it('brings every stage of the file with the gems and items that go with it', () => {
    const phases = phasesOf(LICH)
    expect(phases.map(({ level, final }) => (final ? 'final' : level))).toEqual([
      24,
      28,
      62,
      'final'
    ])
    expect(phases.map(({ selection }) => selection.skillSetId)).toEqual(['2', '3', '4', '1'])
    expect(phases.map(({ selection }) => selection.itemSetId)).toEqual(['2', '2', '2', '1'])
    expect(phases.map(({ configSetId }) => configSetId)).toEqual(['2', '3', '4', '1'])
  })

  it('keeps the file order and the saved sets when the titles say nothing', () => {
    const phases = phasesOf(buildWith({ trees: ['Early', 'Later'], skills: ['A'], items: ['B'] }))
    expect(phases.map(({ title }) => title)).toEqual(['Early', 'Later'])
    expect(phases.map(({ selection }) => selection.skillSetId)).toEqual(['1', '1'])
  })

  it('has none to choose with a single set of everything', () => {
    expect(phasesOf(buildWith({ trees: ['A'], skills: ['B'], items: ['C'] }))).toEqual([])
  })

  it('shows as chosen the stage whose tree is on the screen, even with other gems', () => {
    const phases = phasesOf(LICH)
    const saved = savedSelection(LICH)
    expect(phaseShown(phases, saved)?.level).toBe(24)
    expect(phaseShown(phases, { ...saved, skillSetId: '4' })?.level).toBe(24)
    expect(phaseShown(phases, { ...saved, treeIndex: 4 })?.final).toBe(true)
  })
})

describe('phaseAtLevel', () => {
  it('is the last stage the person reached, and never the end of the guide by its name', () => {
    const at = (level: number) => phaseAtLevel(phasesOf(LICH), level)?.selection.treeIndex
    expect([3, 24, 27, 28, 61, 62, 77].map(at)).toEqual([1, 1, 1, 2, 2, 3, 3])
  })

  it('says nothing when the file gives no levels', () => {
    const phases = phasesOf(buildWith({ trees: ['Early', 'Later'], skills: ['A'], items: ['B'] }))
    expect(phaseAtLevel(phases, 30)).toBeNull()
  })
})

describe('engineSelection', () => {
  it('asks for the stage on the screen, at its own level', () => {
    const [, , late] = phasesOf(LICH)
    expect(late && engineSelection(LICH, late.selection)).toEqual({
      spec: 3,
      itemSet: 2,
      skillSet: 4,
      configSet: 4,
      level: 62
    })
    expect(engineSelection(LICH, savedSelection(LICH))).toMatchObject({
      spec: 1,
      level: 24,
      mainSocketGroup: 2
    })
  })
})

describe('shownNumbers', () => {
  it('rounds what came and leaves out what did not', () => {
    const missing = { value: null, overCap: null, max: null }
    const stats = {
      resources: { life: 443.6, energyShield: null },
      offence: { fullDps: 0, combinedDps: 566.97, totalDps: 160.7 },
      resistances: {
        fire: { value: 41, overCap: 0, max: 75 },
        cold: missing,
        lightning: missing,
        chaos: { value: 0, overCap: 0, max: 75 }
      }
    } as unknown as Parameters<typeof shownNumbers>[0]
    expect(shownNumbers(stats)).toEqual({ life: 444, damage: 567, fire: 41, chaos: 0 })
  })
})

describe('shownDamageOf', () => {
  const of = (offence: object) =>
    shownDamageOf({ offence } as unknown as Parameters<typeof shownDamageOf>[0])

  it('follows the number on the screen, not only the main skill', () => {
    expect(of({ fullDps: 90, fullDpsSource: 'minion', damageSource: 'player' })).toBe('minions')
    expect(of({ fullDps: 90, fullDpsSource: 'player', damageSource: 'minion' })).toBe('player')
    expect(of({ fullDps: 90, fullDpsSource: 'mixed', damageSource: 'minion' })).toBe('player')
    expect(of({ fullDps: 0, fullDpsSource: 'player', damageSource: 'minion' })).toBe('oneMinion')
    expect(of({ fullDps: 0, damageSource: 'player' })).toBe('player')
  })
})
