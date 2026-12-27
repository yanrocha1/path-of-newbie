import { describe, expect, it } from 'vitest'
import type {
  Poe2NodeToAdd,
  Poe2NodeToRemove,
  Poe2SupportValues,
  Poe2UpgradeGain
} from '../engine/upgrade-values'
import { bestNodeSwaps, nodeSwapCandidates } from './node-swaps'
import { bestSupportSwaps } from './support-swaps'

const gain = (part: Partial<Poe2UpgradeGain>): Poe2UpgradeGain => ({
  damage: part.hits ?? 0,
  hits: 0,
  toughness: 0,
  minionToughness: 0,
  area: null,
  speed: 0,
  spiritUsed: 0,
  manaCost: 0,
  ...part
})

describe('bestSupportSwaps', () => {
  const option = (
    gemId: string,
    index: number,
    part: Partial<Poe2UpgradeGain>,
    lineage = false
  ) => ({
    gemId,
    name: gemId,
    lineage,
    fullyRead: true,
    swaps: [{ index, gain: gain(part), worse: [], lacks: null }]
  })
  const values: Poe2SupportValues = {
    group: 1,
    skill: 'Plague Harvester',
    minion: true,
    worn: [
      { index: 2, gemId: 'rage', name: 'Rage III', gain: gain({}), seen: false },
      { index: 3, gemId: 'mastery', name: 'Minion Mastery', gain: gain({ hits: 0.12 }), seen: true }
    ],
    freeIndex: 4,
    supports: [
      option('over-unseen', 2, { hits: 0.4 }),
      option('bleed', 3, { damage: 0.3, hits: 0 }),
      {
        ...option('frail', 3, {}),
        swaps: [{ index: 3, gain: gain({ hits: 0.2 }), worse: ['Minion.TotalEHP'], lacks: null }]
      },
      option('lineage', 3, { hits: 0.18 }, true),
      {
        ...option('starved', 3, { hits: 0.5 }),
        swaps: [{ index: 3, gain: gain({ hits: 0.5 }), worse: [], lacks: { spirit: 12 } }]
      },
      option('hungry', 3, { hits: 0.4, spiritUsed: 0.3 }),
      { ...option('catch', 3, { hits: 0.4 }), fullyRead: false },
      option('good', 3, { hits: 0.1 }),
      option('extra', 4, { hits: 0.15 })
    ]
  }

  it('offers only swaps that cost nothing the person can feel', () => {
    const names = bestSupportSwaps(values, { goal: 'damage' }).map(({ support }) => support.gemId)
    expect(names).toEqual(['extra', 'good'])
    const rare = bestSupportSwaps(values, { goal: 'damage', lineage: true })
    expect(rare.map(({ support }) => support.gemId)).toEqual(['lineage', 'extra', 'good'])
    expect(rare.map(({ replaces }) => replaces?.gemId ?? null)).toEqual([
      'mastery',
      null,
      'mastery'
    ])
  })
})

describe('node swaps', () => {
  const node = {
    kind: 'notable',
    stats: [],
    attributePoints: 0,
    fullyRead: true,
    worse: [],
    lacks: null
  } as const
  const add: Poe2NodeToAdd = {
    ...node,
    id: 1,
    name: 'new',
    nodes: [1, 2],
    points: 2,
    from: 30,
    gain: gain({ hits: 0.2 })
  }
  const branch = (id: number, nodes: number[], hits: number, seen = true): Poe2NodeToRemove => ({
    ...node,
    id,
    name: `n${id}`,
    nodes,
    points: nodes.length,
    gain: gain({ hits }),
    seen
  })

  it('gives back the cheapest points, never its own root nor an effect the engine cannot see', () => {
    const removes = [
      branch(30, [30], 0),
      branch(40, [40], 0, false),
      branch(41, [41, 40], 0),
      branch(50, [50], -0.001),
      branch(60, [60, 61], -0.004),
      branch(70, [70], -0.1)
    ]
    const [swap, ...others] = nodeSwapCandidates({
      measured: 'all-minions',
      mainSkill: 'Plague Harvester',
      minion: true,
      pointsUsed: 9,
      mostPoints: 9,
      adds: [add],
      removes
    })
    expect(others).toEqual([])
    expect(swap?.remove.map(({ id }) => id)).toEqual([60])
  })

  it('keeps only what the whole measurement confirms', () => {
    const swap = { add, remove: [branch(60, [60, 61], -0.004)] }
    const measured = [
      { ...swap, gain: gain({ hits: 0.19 }), worse: [], lacks: null },
      { ...swap, gain: gain({ hits: 0.3 }), worse: [], lacks: { int: 4 } },
      { ...swap, gain: gain({ hits: 0.25 }), worse: ['ManaRegenRecovery'], lacks: null }
    ]
    expect(bestNodeSwaps(measured, 'damage', true)).toEqual([measured[0]])
  })
})
