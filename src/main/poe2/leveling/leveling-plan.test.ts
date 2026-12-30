import { expect, it } from 'vitest'
import {
  editsIn,
  guideActs,
  makePlan,
  marksIn,
  NOBODY,
  NO_EDITS,
  NO_MARKS,
  whereOf,
  type LevelingAct,
  type LevelingEdits,
  type LevelingPerson
} from '../../../shared/poe2/leveling'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from './guide-game'
import { pretendGuide } from './leveling-pretend.test-support'

const readGame = guideGameReader(getPobEngineResourcePaths().pobRoot)

const wand =
  'Rarity: RARE\nGrim Song\nWithered Wand\nItem Level: 20\nImplicits: 0\n+40 to maximum Life'
const ring =
  'Rarity: RARE\nDoom Loop\nTopaz Ring\nLevelReq: 16\nImplicits: 0\n+20% to Lightning Resistance\nGo to Keth and kill the queen'
const staged = pretendGuide([
  { title: 'Level 1-20', nodes: [101, 102, 103], gems: [['Contagion', 'Rapid Casting I']] },
  {
    title: 'Level 21-45',
    nodes: [101, 102, 104, 105],
    gems: [
      ['Contagion', 'Rapid Casting II'],
      ['Despair', 'Efficiency I']
    ],
    pieces: { 'Weapon 1': wand, 'Ring 1': ring }
  },
  {
    title: 'Endgame',
    nodes: [101, 104, 105, 106],
    gems: [['Essence Drain', 'Rapid Casting II'], ['Contagion']],
    pieces: { 'Weapon 1': wand, 'Ring 1': ring }
  }
]).build

async function planOf(
  build = staged,
  {
    person = NOBODY,
    marks = NO_MARKS,
    edits = NO_EDITS
  }: { person?: LevelingPerson; marks?: typeof NO_MARKS; edits?: LevelingEdits } = {}
) {
  const guide = guideActs(build, await readGame())
  return makePlan({ build: 'a', path: 'b', guide, edits, marks, person, said: null })
}
const shown = ({ steps }: LevelingAct) =>
  steps
    .filter(({ from }) => from !== 'campaign')
    .map((step) =>
      [
        step.level,
        step.kind,
        step.kind === 'gem' || step.kind === 'support'
          ? `${step.gem}${step.instead ? ` < ${step.instead}` : ''}`
          : step.kind === 'piece'
            ? (step.base ?? step.unique)
            : step.kind === 'points'
              ? `+${step.take} -${step.back}`
              : ''
      ].join(' ')
    )

it('ties the stages of a guide to the acts by the level', async () => {
  const { acts } = await planOf()
  expect(acts.map((act) => shown(act))).toEqual([
    // At the level that has them, and never at the first one.
    ['1 gem Contagion', '1 support Rapid Casting I', '4 points +3 -0'],
    [
      '21 points +2 -1',
      '21 support Rapid Casting II < Rapid Casting I',
      '21 piece Withered Wand',
      '21 piece Topaz Ring'
    ],
    // The stage begins before the level the game asks for this gem.
    ['31 gem Despair', '31 support Efficiency I'],
    [],
    [],
    [],
    // A curse leaves and the new main skill comes: nobody said that one is for the other.
    ['65 points +1 -1', '65 gem Essence Drain', '65 support Rapid Casting II']
  ])
  expect(acts.map(({ unknown }) => unknown)).toEqual([['pieces'], [], [], [], [], [], []])
  // In use, also where nothing of it is new.
  expect(acts[3]!.skills).toEqual([
    {
      gem: 'Contagion',
      step: null,
      main: true,
      supports: [{ gem: 'Rapid Casting II', step: null }]
    },
    { gem: 'Despair', step: null, main: false, supports: [{ gem: 'Efficiency I', step: null }] }
  ])
  // What the author wrote in a piece goes no further than the kinds of modifier the app knows.
  const pieces = acts[1]!.steps.flatMap((step) => (step.kind === 'piece' ? [step.lookFor] : []))
  expect(pieces.map((words) => words.map(({ en }) => en))).toEqual([
    ['Maximum life'],
    ['Lightning resistance']
  ])
})

it('says what a guide with only its last stage does not tell', async () => {
  const { build } = pretendGuide([
    {
      title: 'Default',
      nodes: [101],
      gems: [['Despair', 'Efficiency I']],
      pieces: { Helmet: wand }
    }
  ])
  const { acts } = await planOf(build)
  expect(
    acts
      .slice(0, 6)
      .every(
        ({ skills, steps }) =>
          skills.length === 0 &&
          steps.every(({ from, id }) => from === 'campaign' || id === 'ready/despair')
      )
  ).toBe(true)
  expect(acts.map(({ unknown }) => unknown.length)).toEqual([3, 3, 3, 3, 3, 3, 0])
  expect(acts[6]!.skills.map(({ gem }) => gem)).toEqual(['Despair'])
})

it('does not lend to the first levels the one set of gems of the last', async () => {
  const xml = pretendGuide([
    { title: 'Act 1', nodes: [101], gems: [['Despair']] },
    { title: 'Act 3', nodes: [101, 102], gems: [['Despair']] }
  ]).xml.replace(/<SkillSet id="1"[\s\S]*?<\/SkillSet>/, '')
  const { parsePob2Xml } = await import('../build/pob-parser')
  const { acts } = await planOf(
    parsePob2Xml(xml, { kind: 'code', importedAt: '2026-12-25T00:00:00.000Z' })
  )
  expect(acts[0]!.unknown).toContain('gems')
  expect(shown(acts[2]!)).toEqual(['31 points +1 -0'])
})

it('keeps what the person marked over what the game told, and asks for one thing at a time', async () => {
  const person: LevelingPerson = {
    level: 34,
    act: 3,
    actNow: 1,
    rewards: new Set(['a1-frio', 'a2-raio']),
    ascended: 2,
    taken: null
  }
  const marks = marksIn({
    version: 1,
    steps: {
      'bonus/a1-frio': false,
      'bonus/a1-spirit': true,
      'bonus/a4-tat-fogo': true,
      bad: 'yes'
    },
    options: { 'bonus/a4-tat-fogo': 'fire', 'bonus/a1-frio': 'fire' }
  })!
  const plan = await planOf(staged, { person, marks })
  const steps = plan.acts.flatMap((act) => act.steps)
  const stateOf = (id: string) => steps.find((step) => step.id === id)?.state
  expect([plan.now, plan.nowFrom, plan.backIn]).toEqual([3, 'game', 1])
  expect(
    ['bonus/a1-frio', 'bonus/a1-spirit', 'bonus/a2-raio', 'ascendancy/2'].map(stateOf)
  ).toEqual(['later', 'done', 'seen', 'seen'])
  expect(plan.left).toContain('bonus/a1-frio')
  expect(plan.left).not.toContain('bonus/a2-raio')
  expect(steps.filter(({ state }) => state === 'now').map(({ id }) => id)).toEqual([plan.next])
  expect(plan.next).toBe('gem/despair')
  expect(plan.earned.has).toMatchObject({
    spirit: 30,
    cold: 0,
    lightning: 10,
    fire: 5,
    ascendancy: 2
  })
  expect(plan.earned.all).toMatchObject({
    points: 24,
    spirit: 100,
    cold: 10,
    fire: 15,
    ascendancy: 4
  })
})

it('tells the act by the areas, and by the level when they cannot be the highest', () => {
  const at = (level: number | null, act: LevelingPerson['act']) => {
    const { now, nowFrom, over } = whereOf({ ...NOBODY, level, act }, null)
    return [now, nowFrom, over.is]
  }
  expect([at(null, null), at(20, null), at(66, null), at(66, 6), at(66, 7)]).toEqual([
    [1, null, false],
    [2, 'level', false],
    [6, 'level', false],
    [6, 'game', false],
    [7, 'game', true]
  ])
  // An older version did not read the areas: back in the first act, this is not where they got to.
  expect([at(50, 1), at(90, 2)]).toEqual([
    [4, 'level', false],
    [7, 'game', true]
  ])
  expect(whereOf(NOBODY, 'done')).toMatchObject({ now: 7, nowFrom: 'person' })
})

it('puts what the AI wrote over the guide, act by act', async () => {
  const edits = editsIn({
    version: 1,
    acts: {
      1: {
        skills: [{ gem: 'Bonestorm', level: 10, supports: [{ gem: 'Efficiency I', level: 10 }] }]
      },
      9: { skills: [] }
    },
    choices: {
      'bonus/a3-veneno': { option: 'mana', why: { pt: 'Falta mana', en: 'Falta mana' } },
      'bonus/a1-frio': { option: 'mana' }
    }
  })!
  const { acts, byAi } = await planOf(staged, { edits })
  expect(byAi).toBe(true)
  expect(shown(acts[0]!)).toEqual(['4 points +3 -0', '10 gem Bonestorm', '10 support Efficiency I'])
  // The guide goes on from what the AI put before it.
  expect(shown(acts[1]!)).toContain('15 gem Contagion')
  expect(Object.keys(edits.choices)).toEqual(['bonus/a3-veneno'])
  const venom = acts[2]!.steps.find(({ id }) => id === 'bonus/a3-veneno')
  expect(venom).toMatchObject({ from: 'campaign', choice: { advised: 'mana', taken: null } })
})
