import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { orderParts, type ChosenPart, type Poe2Build } from '../../../shared/poe2/build'
import { phasesOf } from '../../../shared/poe2/build/phases'
import {
  begunPhaseChange,
  nextPhaseChange,
  type PhaseChange
} from '../../../shared/poe2/live/phase-change'
import { pointsAhead } from '../../../shared/poe2/live/points-ahead'
import { pathStages } from '../../../shared/poe2/live/said-points'
import { inOrder } from '../../../shared/poe2/live/way-ahead'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../shared/poe2/tree'
import { SwapHistory } from '../swap/swap-history'
import { BroughtBuilds } from './brought-builds'
import { Poe2BuildStore } from './build-store'
import { factsOfText } from './part-files'
import { PartsDesk } from './parts-desk'
import { CONTAGION, GAME, SWIFT } from './pretend-game.test-support'

// Two invented guides of one class, in the shape a site exports them: every level is 0 or 1 to 100.
const always = (id: string, more: object = {}) => ({ id, level_interval: [1, 100], ...more })
const guide = (name: string, passives: readonly object[], supports: readonly string[] = []) =>
  JSON.stringify({
    name,
    ascendancy: 'Witch3',
    passives,
    skills: [
      {
        id: CONTAGION,
        level_interval: [0, 100],
        support_skills: supports.map((id) => ({ id, level_interval: [0, 100] }))
      }
    ]
  })
const FIRST = guide(
  'Author Build - Campaign',
  ['p1', 'p2', 'p3'].map((id) => always(id))
)
/** Not of one list: the points of a set of weapons are in the middle of the others. */
const SECOND = [
  guide('Other Build - Campaign', [always('p1'), always('p2')]),
  guide(
    'Other Build - Act 4 Decay +',
    [always('p1'), always('p2', { weapon_set: 1 }), always('p6'), always('a1'), always('a2')],
    [SWIFT]
  ),
  guide(
    "Other Build - T15's",
    ['p1', 'p2', 'p4', 'p5', 'p6', 'a1', 'a2'].map((id) => always(id)),
    [SWIFT]
  )
]

let folder = ''
let store: Poe2BuildStore
let brought: BroughtBuilds
let desk: PartsDesk
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-two-guides-'))
  const game = async () => GAME
  store = new Poe2BuildStore({ userDataDir: folder, plannerData: game })
  brought = new BroughtBuilds(folder, game)
  desk = new PartsDesk({ store, brought, history: new SwapHistory(() => store.folder()), game })
})
afterEach(() => rm(folder, { recursive: true, force: true }))

async function bothGuides(): Promise<Poe2Build> {
  for (const [text, page] of [[FIRST, 'one'], ...SECOND.map((text) => [text, 'two'])]) {
    await brought.add({
      fileName: `${JSON.parse(text!).name}.build`,
      site: 'maxroll.gg',
      guide: `maxroll.gg/poe2/build-guides/${page}`,
      text: text!
    })
  }
  const facts = await brought.list()
  expect(facts.every(({ fileLevel, nameLevel }) => fileLevel === null && nameLevel === null)).toBe(
    true
  )
  // Only the act is said; every other level is a guess, and is said to be one.
  expect(orderParts(facts).flatMap(({ name, isSure }) => (isSure ? [name] : []))).toEqual([
    'Other Build - Act 4 Decay +'
  ])
  const chosen: Record<string, [level: number, used: boolean]> = {
    'Author Build - Campaign': [1, true],
    'Other Build - Campaign': [1, false],
    'Other Build - Act 4 Decay +': [41, true],
    "Other Build - T15's": [80, true]
  }
  const parts = facts.map(({ id, name }): ChosenPart => {
    const [level, used] = chosen[name]!
    return { id, level, by: 'person', used }
  })
  const result = await desk.join({ into: null, parts, drop: [], withoutSwaps: false })
  if (!('build' in result)) {
    throw new Error('not joined')
  }
  return result.build
}

it('goes from one guide to the other at the level the person said', async () => {
  const build = await bothGuides()
  expect(phasesOf(build).map(({ level, until }) => [level, until])).toEqual([
    [1, 40],
    [41, 79],
    [80, 100]
  ])
  expect(build.sets.trees[0]?.nodes).toEqual([1, 2, 3])
  // The one the person did not choose stays, for them to change their mind.
  expect((await desk.partsOf('first')).map(({ name, used }) => [name, used])).toContainEqual([
    'Other Build - Campaign',
    false
  ])
})

it('says before the change and at it what to give back, to take, and what changes its set', async () => {
  const build = await bothGuides()
  const change = {
    part: { level: 41 },
    back: 1,
    taken: 3,
    toWeapons: 1,
    gemsIn: ['Swift Affliction']
  } satisfies { part: object } & Partial<Omit<PhaseChange, 'part'>>
  expect(nextPhaseChange(build, 39)).toMatchObject(change)
  expect(begunPhaseChange(build, 40)).toBeNull()
  expect(begunPhaseChange(build, 41)).toMatchObject(change)
  expect(begunPhaseChange(build, 80)).toMatchObject({ part: { level: 80 }, toEveryWeapon: 1 })
})

/** The pretend game's own tree, as the screens read it. */
const TREE = (() => {
  const nodes = [...GAME.nodes.values()].map(({ id, links, ascendancy }) => ({
    id,
    x: 0,
    y: 0,
    kind: GAME.starts.has(id) ? (ascendancy ? 'ascendancy-start' : 'class-start') : 'small',
    name: '',
    stats: [],
    edges: links,
    ...(ascendancy && { ascendancy })
  }))
  return {
    nodes: Object.fromEntries(nodes.map((node) => [node.id, node as unknown as Poe2TreeNode]))
  } as unknown as Poe2CompactTree
})()
function aheadOf(build: Poe2Build, level: number, taken: readonly number[]) {
  const { next, ...ahead } = pointsAhead({ tree: TREE, stages: pathStages(build), level, taken })
  const who = { taken, level, className: 'witch' } as const
  return { ...ahead, list: inOrder(next, build, TREE, who).map(({ id }) => id) }
}

it('gives at that level the points of the new guide, and those to give back', async () => {
  const build = await bothGuides()
  expect(aheadOf(build, 41, [1, 2, 3, 21, 22])).toMatchObject({
    stage: 1,
    giveBack: [3],
    // 5 before 4, which only the point to give back leads to.
    list: [6, 5, 4]
  })
})

it('lists the points of a set of weapons where the guide has them, not after all the others', async () => {
  const points = [always('p1'), always('p2', { weapon_set: 1 }), always('a1'), always('a2')]
  const build = await store.importText(
    guide('Other Build', [...points, always('p6'), always('p5')]),
    'Other.build'
  )
  expect(aheadOf(build, 10, [21, 22]).list).toEqual([1, 2, 6, 5])
})

it('reads the level and the act a long name ends with, and shows them', () => {
  const long = 'Guia Inventado do Monge das Montanhas Congeladas do Norte Distante e Além'
  const read = (name: string) =>
    factsOfText(
      { id: 'x', fileName: 'download.build', guide: '', text: guide(name, [always('p1')]) },
      GAME
    )
  for (const [from, more] of [1, 40, 65, 80].flatMap((from) =>
    ['', ' xx', ' com Gelo e Raio'].map((more) => [from, more] as const)
  )) {
    const facts = read(`${long}${more} - Level ${from}-100`)
    expect(facts).toMatchObject({ nameLevel: from, lastLevel: 100 })
    expect(facts.name.length).toBeLessThanOrEqual(80)
    expect(facts.name).toContain(`Level ${from}-100`)
  }
  const acts = [`${long} - Act 1`, `${long} - Act 3`, `${long} - Endgame`].map(read)
  expect(orderParts(acts).slice(0, 2)).toMatchObject([
    { level: 1, isSure: true },
    { level: 31, isSure: true }
  ])
})
