import { expect, it } from 'vitest'
import {
  guideActs,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  whereOf
} from '../../../shared/poe2/leveling'
import type { Poe2Build } from '../../../shared/poe2/build'
import { planSaid } from '../build-tools/leveling-words'
import { buildOfPlanner } from '../build/planner-build'
import { readPlannerFile } from '../build/planner-file'
import { plannerGameDataReader } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import { CompactTreeReader } from '../engine/compact-tree-reader'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from './guide-game'
import { pretendGuide } from './leveling-pretend.test-support'

const { pobRoot, treesDir } = getPobEngineResourcePaths()
const readGame = guideGameReader(pobRoot)

const planOf = async (build: Poe2Build) => {
  const guide = guideActs(build, await readGame())
  const parts = { build: 'a', path: '', edits: NO_EDITS, marks: NO_MARKS, person: NOBODY }
  return makePlan({ ...parts, guide, said: null })
}
const stepsOf = async (build: Poe2Build) =>
  (await planOf(build)).acts.flatMap(({ steps }) => steps.filter(({ from }) => from === 'guide'))
const pieces = async (build: Poe2Build) =>
  (await stepsOf(build)).flatMap((step) =>
    step.kind === 'piece' ? [[step.act, step.level, step.slot, step.base]] : []
  )
const rare = (base: string, level: number): string =>
  `Rarity: RARE\nGrim Song\n${base}\nLevelReq: ${level}\nImplicits: 0\n+40 to maximum Life`

it('keeps a piece the author only describes, with what they wrote for the person alone', async () => {
  const text = JSON.stringify({
    name: 'x',
    ascendancy: 'Witch1',
    passives: [],
    skills: [],
    inventory_slots: [
      {
        inventory_id: 'Helm1',
        level_interval: [5, 40],
        additional_text: '+30 to maximum Life, dropped by Count Geonor'
      },
      { inventory_id: 'Helm1', level_interval: [41, 100], additional_text: 'A better one' },
      { inventory_id: 'Boots1', level_interval: [20, 100], additional_text: 'Any with speed' }
    ]
  })
  const game = await plannerGameDataReader(pobRoot)()
  const { xml, plan } = buildOfPlanner(readPlannerFile(text), game)
  const build = parsePob2Xml(xml, {
    kind: 'planner',
    importedAt: '2026-12-25T00:00:00.000Z',
    fileName: 'guide.build',
    plan
  })
  expect(await pieces(build)).toEqual([
    [1, 5, 'helmet', null],
    [2, 20, 'boots', null],
    [3, 41, 'helmet', null]
  ])
  const steps = await stepsOf(build)
  expect(steps[0]).toMatchObject({ lookFor: [{ en: 'Maximum life' }] })
  expect(steps[0]).toMatchObject({ said: '+30 to maximum Life, dropped by Count Geonor' })
  // Nowhere else, and never to the AI.
  const others = JSON.stringify(steps, (key, value) => (key === 'said' ? undefined : value))
  expect(others).not.toMatch(/Geonor|dropped|better/)
  const told = planSaid(await planOf(build))
  expect(told).toContain('helmet at 5')
  expect(told).not.toMatch(/Geonor|dropped|better/)
})

it('keeps a piece whose base the game does not have', async () => {
  const { build } = pretendGuide([
    { title: 'Level 5', nodes: [], gems: [], pieces: { Helmet: rare('Any good helmet', 3) } },
    { title: 'Endgame', nodes: [], gems: [], pieces: { Helmet: rare('Rusted Greathelm', 3) } }
  ])
  expect(await pieces(build)).toEqual([
    [1, 5, 'helmet', null],
    [7, 65, 'helmet', 'Rusted Greathelm']
  ])
})

it('asks for a piece in the act that can wear it, and never one replaced before that', async () => {
  const at = (title: string, slots: Record<string, string>) => ({
    title,
    nodes: [],
    gems: [],
    pieces: slots
  })
  const { build } = pretendGuide([
    at('Level 2', { Helmet: rare('Rusted Greathelm', 40), Boots: rare('Rough Greaves', 40) }),
    at('Level 20', { Helmet: rare('Rusted Greathelm', 40), Boots: rare('Iron Greaves', 20) })
  ])
  const all = await pieces(build)
  expect(all.find(([, , slot]) => slot === 'helmet')?.slice(0, 2)).toEqual([3, 40])
  expect(all.filter(([, , slot]) => slot === 'boots')).toEqual([[2, 20, 'boots', 'Iron Greaves']])
})

it('says that a piece leaves only when it had that very place and is nowhere else', async () => {
  const at = (title: string, slots: Record<string, string>, weaponSet = 1) => ({
    stage: { title, nodes: [], gems: [], pieces: slots },
    weaponSet
  })
  const leaves = async (...told: ReturnType<typeof at>[]) => {
    const { build } = pretendGuide(told.map(({ stage }) => stage))
    const items = build.sets.items.map((set, one) => ({ ...set, ...told[one], stage: undefined }))
    const steps = await stepsOf({ ...build, sets: { ...build.sets, items } } as Poe2Build)
    return steps.flatMap((step) =>
      step.kind === 'piece' ? [[step.slot, step.base, step.leaves]] : []
    )
  }
  const [iron, ruby, gold] = [rare('Iron Ring', 1), rare('Ruby Ring', 1), rare('Gold Ring', 1)]
  const [bone, withered] = [rare('Bone Wand', 1), rare('Withered Wand', 1)]
  // The ring of the second place only goes to the first.
  expect(
    await leaves(
      at('Level 5', { 'Ring 1': iron, 'Ring 2': ruby }),
      at('Level 40', { 'Ring 1': ruby, 'Ring 2': gold })
    )
  ).toContainEqual(['ring2', 'Gold Ring', null])
  expect(
    await leaves(
      at('Level 5', { 'Ring 1': iron, 'Ring 2': ruby }),
      at('Level 40', { 'Ring 1': iron, 'Ring 2': gold })
    )
  ).toContainEqual(['ring2', 'Gold Ring', 'Ruby Ring'])
  // The weapon of the first set stays in it while the second one is in use.
  expect(
    await leaves(
      at('Level 5', { 'Weapon 1': bone }),
      at('Level 40', { 'Weapon 1': bone, 'Weapon 1 Swap': withered }, 2)
    )
  ).toContainEqual(['weapon', 'Withered Wand', null])
  expect(
    await leaves(at('Level 5', { 'Weapon 1': bone }), at('Level 40', { 'Weapon 1': withered }))
  ).toContainEqual(['weapon', 'Withered Wand', 'Bone Wand'])
  // The place was empty in between.
  expect(
    await leaves(
      at('Level 5', { 'Ring 1': iron, 'Weapon 1': bone }),
      at('Level 30', { 'Weapon 1': bone }),
      at('Level 50', { 'Ring 1': gold, 'Weapon 1': bone })
    )
  ).toContainEqual(['ring1', 'Gold Ring', null])
})

it('waits for the level that can use a support', async () => {
  const { build } = pretendGuide([
    { title: 'Level 3', nodes: [], gems: [['Spark', 'Chain III']] },
    { title: 'Level 60', nodes: [], gems: [['Spark', 'Chain III']] }
  ])
  const steps = await stepsOf(build)
  expect(steps.map(({ id, level }) => [id, level])).toEqual([
    ['gem/spark', 3],
    ['support/spark/chain-iii', 14]
  ])
})

it('counts no bonus of the campaign as a point to spend', async () => {
  // As a file of Path of Building marks them.
  const rewards = [34570, 46213, 17386, 22820, 49308]
  const { build } = pretendGuide([
    { title: 'Level 1', nodes: [101], gems: [] },
    { title: 'Level 40', nodes: [101, 102, ...rewards], gems: [] }
  ])
  const points = (await stepsOf(build)).filter(({ kind }) => kind === 'points')
  expect(points).toMatchObject([{ take: 1 }, { take: 1 }])
  const tree = await new CompactTreeReader(treesDir).read('1_0')
  expect(rewards.filter((id) => tree?.nodes[String(id)])).toEqual([])
})

it('does not end the campaign of a second character by what was said of the first', () => {
  const at = (level: number, act: 1 | null) => whereOf({ ...NOBODY, level, act }, 'done').over.is
  expect([at(10, null), at(40, 1), at(66, null)]).toEqual([false, false, true])
})
