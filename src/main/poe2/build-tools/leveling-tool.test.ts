import { beforeEach, expect, it } from 'vitest'
import {
  guideActs,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  type LevelingEdits
} from '../../../shared/poe2/leveling'
import { plannerGameDataReader } from '../build/planner-game-data'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from '../leveling/guide-game'
import { pretendGuide } from '../leveling/leveling-pretend.test-support'
import { supportGemReader } from '../swap/support-gems'
import { itemBaseReader } from './item-bases'
import { levelingTool } from './leveling-tool'
import { ToolRefused } from './tool-refused'

const { pobRoot } = getPobEngineResourcePaths()
const readGame = plannerGameDataReader(pobRoot)
const readSupports = supportGemReader(pobRoot)
const readBases = itemBaseReader(pobRoot)
const { build } = pretendGuide([{ title: 'Endgame', nodes: [], gems: [['Comet']] }])
let edits: LevelingEdits

const planOf = async () =>
  makePlan({
    build: 'one',
    path: '',
    guide: guideActs(build, await guideGameReader(pobRoot)()),
    edits,
    marks: NO_MARKS,
    person: NOBODY,
    said: null
  })
const noEngine = async (): Promise<never> => {
  throw new ToolRefused('no engine')
}
const call = async (args: Record<string, unknown>): Promise<string> =>
  levelingTool(
    {
      leveling: {
        get: planOf,
        write: async (alter) => {
          edits = await alter(edits, {} as never)
          return planOf()
        }
      },
      names: async () => ({
        game: await readGame(),
        supports: await readSupports(),
        bases: await readBases(),
        effects: {} as never,
        modifiers: async () => []
      }),
      choose: noEngine,
      readTree: async () => null,
      measurer: {} as never
    },
    args,
    'chat',
    new AbortController().signal
  )
const act1 = (part: Record<string, unknown>) => call({ acts: [{ act: 1, ...part }] })

beforeEach(() => {
  edits = NO_EDITS
})

it('writes what depends on the build, and the table keeps the rest', async () => {
  const before = (await planOf()).acts[0]!
  const told = await act1({
    skills: [
      { gem: 'spark', supports: [{ gem: 'Accelerated Growth', instead: 'Acrimony', level: 9 }] }
    ],
    pieces: [{ slot: 'boots', look_for: ['Movement speed'], why: 'Andar mais rápido.' }]
  })
  expect(told).toContain('1 of the swaps were not measured')
  const { steps, skills } = (await planOf()).acts[0]!
  expect(skills.map(({ gem }) => gem)).toEqual(['Spark'])
  expect(steps.find(({ kind }) => kind === 'piece')).toMatchObject({
    from: 'ai',
    lookFor: [{ pt: 'Velocidade de movimento', en: 'Movement speed' }]
  })
  // Only which one comes next may be another.
  const ofTable = (all: typeof steps) =>
    all.filter(({ from }) => from === 'campaign').map((step) => ({ ...step, state: null }))
  expect(ofTable(steps)).toEqual(ofTable(before.steps))
  const { acts } = edits
  await call({ from_guide: true })
  // Put aside, and never erased.
  expect(edits.acts).toEqual(acts)
  expect(await planOf()).toMatchObject({ byAi: false, hasAi: true })
  await act1({ pieces: [] })
  expect(edits.acts[1]?.skills).toEqual(acts[1]?.skills)
  expect((await planOf()).acts[0]!.steps.every(({ from }) => from !== 'ai')).toBe(true)
})

it('shows once a skill the AI wrote twice, with the supports of both', async () => {
  await act1({
    skills: [
      { gem: 'Spark', level: 4, supports: [{ gem: 'Accelerated Growth', level: 9 }] },
      { gem: 'spark', level: 2, supports: [{ gem: 'Acrimony' }, { gem: 'Accelerated Growth' }] }
    ]
  })
  const { steps, skills } = (await planOf()).acts[0]!
  expect(skills).toMatchObject([
    { gem: 'Spark', supports: [{ gem: 'Accelerated Growth' }, { gem: 'Acrimony' }] }
  ])
  const gems = steps.flatMap((step) =>
    step.kind === 'gem' || step.kind === 'support' ? [step.id] : []
  )
  expect(gems.toSorted()).toEqual([
    'gem/spark',
    'support/spark/accelerated-growth',
    'support/spark/acrimony'
  ])
  expect(steps.find(({ id }) => id === 'gem/spark')).toMatchObject({ level: 2 })
})

it('refuses, with nothing written, what is not of the game or not of the AI to say', async () => {
  const all = [
    act1({ skills: [{ gem: 'Sparkle' }] }),
    act1({ skills: [{ gem: 'Spark', supports: [{ gem: 'Invented Support' }] }] }),
    act1({ skills: [{ gem: 'Comet' }] }),
    act1({ pieces: [{ slot: 'ring1', unique: 'Ring of Nothing' }] }),
    act1({ pieces: [{ slot: 'ring1', look_for: ['Great luck'] }] }),
    act1({ rewards: [{ title: '+100 Spirit' }] }),
    act1({ points: [{ take: 5, penalty: 10 }] }),
    act1({ points: [{ take: 5, why: 'Mata o Count Geonor mais rápido.' }] }),
    act1({ points: [{ take: 5, why: 'Dá 40% mais dano.' }] }),
    call({ choices: [{ bonus: 'a3-veneno', option: 'all' }] }),
    call({ choices: [{ bonus: 'a1-spirit', option: 'mana' }] }),
    call({ acts: [{ act: 8, points: [{ take: 1 }] }] })
  ]
  for (const one of await Promise.allSettled(all)) {
    expect(one).toMatchObject({ status: 'rejected', reason: expect.any(ToolRefused) })
  }
  expect(edits).toEqual(NO_EDITS)
})

it('reads the plan with what is not known and no name of the campaign', async () => {
  const told = await call({})
  expect(told).toContain('not known, nobody told: gems, pieces, points')
  expect(told).toContain('choice a3-veneno: stun = ')
  expect(told).not.toMatch(/Geonor|Clearfell|Ogham|Freythorn|Venom/i)
  expect(edits).toEqual(NO_EDITS)
})
