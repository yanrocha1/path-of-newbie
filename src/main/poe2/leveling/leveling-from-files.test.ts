import { beforeAll, expect, it } from 'vitest'
import { reachOf, type Poe2Build } from '../../../shared/poe2/build'
import {
  CAMPAIGN,
  guideActs,
  guideBegins,
  makePlan,
  nextIn,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  type GameOfGuide,
  type LevelingPlan,
  type LevelingStep
} from '../../../shared/poe2/leveling'
import { buildOfPlanner } from '../build/planner-build'
import { readPlannerFile, type PlannerFile } from '../build/planner-file'
import { plannerGameDataReader, type PlannerGameData } from '../build/planner-game-data'
import { joinPlanner } from '../build/planner-join'
import { parsePob2Xml } from '../build/pob-parser'
import { CompactTreeReader } from '../engine/compact-tree-reader'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from './guide-game'

const { pobRoot, treesDir } = getPobEngineResourcePaths()
let data: PlannerGameData
let game: GameOfGuide
beforeAll(async () => {
  data = await plannerGameDataReader(pobRoot)()
  const tree = await new CompactTreeReader(treesDir).read('1_0')
  game = { ...(await guideGameReader(pobRoot)()), tree }
})

type Skill = readonly [string, ...string[]]
type Phase = { level: number; points: number; skills: readonly Skill[]; pieces?: object[] }

/** The first points out of where a class begins. */
function walk(className: string, count: number): string[] {
  const byId = new Map([...data.nodes].map(([key, node]) => [node.id, { key, node }]))
  const begins = [...data.starts].find(([, names]) => names.includes(className))![0]
  const seen = [begins]
  for (const at of seen) {
    for (const link of byId.get(at)?.node.links ?? []) {
      const isFree = data.starts.has(link) || byId.get(link)?.node.ascendancy !== null
      if (!isFree && !seen.includes(link)) {
        seen.push(link)
      }
    }
  }
  return seen.slice(1, count + 1).map((id) => byId.get(id)!.key)
}

function buildOf(
  ascendancy: string,
  phases: readonly Phase[],
  by: 'name' | 'points' = 'name'
): Poe2Build {
  const { className } = data.ascendancies.get(ascendancy)!
  const gem = (name: string): string =>
    [...data.gems.values()].find((one) => one.name === name)!.gameId
  const files = phases.map(({ level, points, skills, pieces = [] }) => {
    const file: PlannerFile = readPlannerFile(
      JSON.stringify({
        name: 'Invented',
        ascendancy,
        passives: walk(className, points),
        skills: skills.map(([skill, ...supports]) => ({
          id: gem(skill),
          support_skills: supports.map(gem)
        })),
        inventory_slots: pieces
      })
    )
    return { level, file }
  })
  const { file, begins } = joinPlanner(files)
  const { xml, plan } = buildOfPlanner(file, data, begins)
  const parts = phases.map(({ level, points }) => ({
    id: String(level),
    name: 'Invented',
    level,
    by,
    points,
    used: true
  }))
  return parsePob2Xml(xml, {
    kind: 'planner',
    importedAt: '2026-12-25T00:00:00.000Z',
    fileName: 'invented.build',
    plan,
    parts,
    reach: reachOf({ level: 1, points: phases.at(-1)!.points, lastLevel: null })
  })
}

const planOf = (build: Poe2Build, level: number | null = null, marks = NO_MARKS): LevelingPlan =>
  makePlan({
    build: 'a',
    path: '',
    guide: guideActs(build, game),
    begins: guideBegins(build),
    edits: NO_EDITS,
    marks,
    person: { ...NOBODY, level },
    said: null
  })
const stepsOf = ({ acts }: LevelingPlan) =>
  acts.flatMap(({ steps }) => steps.filter(({ from }) => from === 'guide'))
const pointsIn = (plan: LevelingPlan) =>
  stepsOf(plan).flatMap((step) => (step.kind === 'points' ? [step] : []))

const LICH: readonly Skill[] = [
  ['Contagion', 'Rapid Casting I'],
  ['Essence Drain', 'Rapid Casting II'],
  ['Despair']
]
const ABYSSUS = { inventory_id: 'Helm1', unique_name: 'Abyssus' }

it('says of one phase of the end only what the game already lets one use', () => {
  const build = buildOf(
    'Witch3',
    [{ level: 1, points: 100, skills: LICH, pieces: [ABYSSUS] }],
    'points'
  )
  const plan = planOf(build, 20)
  expect(plan.begins).toBeNull()
  expect(plan.acts.map(({ unknown }) => unknown.length)).toEqual([3, 3, 3, 3, 3, 3, 0])
  expect(plan.acts.slice(0, 6).every(({ skills }) => skills.length === 0)).toBe(true)
  const early = stepsOf(plan).filter(({ act }) => act < 7)
  expect(early.map(({ act, level, id }) => [act, level, id])).toEqual([
    [1, 1, 'ready/contagion'],
    [1, 6, 'ready/essence-drain'],
    [3, 31, 'ready/despair'],
    [5, 58, 'piece/helmet/abyssus']
  ])
  expect(early.every(({ why }) => why !== null)).toBe(true)
  expect(pointsIn(plan)).toMatchObject([{ act: 7, take: 100, back: 0 }])
})

it('tells the whole campaign of one phase that begins with the character', () => {
  const plan = planOf(buildOf('Witch3', [{ level: 1, points: 100, skills: LICH }]))
  expect(plan.begins).toBe(1)
  expect(plan.acts.some(({ unknown }) => unknown.includes('gems'))).toBe(false)
  expect(stepsOf(plan).find(({ id }) => id === 'gem/despair')).toMatchObject({ act: 3, level: 31 })
  expect(pointsIn(plan).length).toBeGreaterThan(4)
  expect(pointsIn(plan).reduce((sum, { take }) => sum + take, 0)).toBe(100)
})

const FOUR: readonly Phase[] = [
  { level: 1, points: 15, skills: [['Spark']] },
  { level: 20, points: 35, skills: [['Spark'], ['Orb of Storms']] },
  { level: 45, points: 70, skills: [['Comet', 'Rapid Casting I'], ['Orb of Storms']] },
  { level: 70, points: 105, skills: [['Comet', 'Rapid Casting II'], ['Frost Wall']] }
]

it('says what leaves when a phase changes a skill, at its level', () => {
  const steps = stepsOf(planOf(buildOf('Sorceress1', FOUR)))
  const swaps = steps.flatMap((step) =>
    (step.kind === 'gem' || step.kind === 'support') && step.instead
      ? [[step.level, step.gem, step.instead]]
      : []
  )
  expect(swaps).toEqual([
    [45, 'Comet', 'Spark'],
    [70, 'Frost Wall', 'Orb of Storms'],
    [70, 'Rapid Casting II', 'Rapid Casting I']
  ])
})

it('keeps the main skill until the one of the whole phase can be used', () => {
  const plan = planOf(
    buildOf('Sorceress1', [
      { level: 1, points: 30, skills: [['Spark', 'Rapid Casting I']] },
      { level: 31, points: 60, skills: [['Frost Wall'], ['Comet', 'Rapid Casting I']] },
      { level: 61, points: 105, skills: [['Comet', 'Rapid Casting II'], ['Frost Wall']] }
    ]),
    31
  )
  const gems = stepsOf(plan).flatMap((step) => (step.kind === 'gem' ? [step] : []))
  expect(gems.map(({ level, gem, instead }) => [level, gem, instead])).toEqual([
    [1, 'Spark', null],
    [31, 'Frost Wall', null],
    [41, 'Comet', 'Spark']
  ])
})

it('leaves the old main skill in the acts before the new one, and never guesses which it is', () => {
  const plan = planOf(
    buildOf('Sorceress1', [
      { level: 1, points: 10, skills: [['Spark']] },
      { level: 18, points: 60, skills: [['Frost Wall'], ['Comet']] },
      { level: 61, points: 105, skills: [['Orb of Storms', 'Rapid Casting I']] }
    ])
  )
  expect(plan.acts[1]!.skills.map(({ gem }) => gem)).toContain('Spark')
  expect(plan.acts[2]!.skills.map(({ gem }) => gem)).not.toContain('Spark')
  const swaps = stepsOf(plan).flatMap((step) => (step.kind === 'gem' ? [step.instead] : []))
  expect(swaps.slice(0, 3)).toEqual([null, null, null])
})

it('takes one phase with no level and few points as the beginning', () => {
  const build = buildOf('Witch3', [{ level: 1, points: 15, skills: LICH }], 'points')
  const plan = planOf(build)
  expect(plan.begins).toBe(1)
  expect(plan.acts[0]!.unknown).not.toContain('points')
  expect(pointsIn(plan).every(({ act }) => act < 3)).toBe(true)
  expect(pointsIn(plan).reduce((sum, { take }) => sum + take, 0)).toBe(15)
})

it('does not ask twice for what was marked before the guide began', () => {
  const build = buildOf('Witch3', [{ level: 20, points: 100, skills: LICH, pieces: [ABYSSUS] }])
  const marks = { ...NO_MARKS, steps: { 'ready/contagion': true } }
  const again = stepsOf(planOf(build, 20, marks)).filter(({ id }) => id.startsWith('gem/'))
  expect(again.map(({ id, state }) => [id, state === 'done'])).toEqual([
    ['gem/contagion', true],
    ['gem/essence-drain', false],
    ['gem/despair', false]
  ])
})

it('goes on by the level alone, and still waits for a bonus', () => {
  const build = buildOf('Sorceress1', FOUR)
  expect(planOf(build, 20)).toMatchObject({ now: 2, next: 'gem/orb-of-storms' })
  expect(planOf(build, 47)).toMatchObject({ now: 4, next: 'gem/comet' })
  expect(planOf(build, 52)).toMatchObject({ now: 4, next: 'bonus/a4-mana' })
  const behind = [76, 91].map((level) => ({ kind: 'points', level }) as LevelingStep)
  expect(nextIn(behind, 95)?.level).toBe(91)
})

const SEVEN = [1, 14, 25, 38, 50, 62, 80].map((level, at): Phase => ({
  level,
  points: 12 + at * 15,
  skills: [[at < 3 ? 'Rolling Slam' : 'Earthquake'], ...(at > 4 ? [['Seismic Cry'] as const] : [])]
}))

it('begins another build where the character is, with nothing of the one before', () => {
  const [before, after] = [buildOf('Sorceress1', FOUR), buildOf('Warrior1', SEVEN)].map((build) =>
    planOf(build, 50)
  )
  expect([before!.now, after!.now]).toEqual([4, 4])
  const gems = after!.acts.flatMap(({ skills }) => skills.map(({ gem }) => gem))
  expect(new Set(gems)).toEqual(new Set(['Rolling Slam', 'Earthquake', 'Seismic Cry']))
  const next = after!.acts[3]!.steps.find(({ id }) => id === after!.next)
  expect(next?.level).toBeGreaterThanOrEqual(46)
})

it('puts seven phases of another class each in its act, and names where the points lead', async () => {
  const plan = planOf(buildOf('Warrior1', SEVEN))
  expect(plan.acts.every(({ unknown }) => !unknown.includes('gems'))).toBe(true)
  for (const { act, level } of stepsOf(plan)) {
    const { from, to } = CAMPAIGN.acts[act - 1]!
    expect(level).toBeGreaterThanOrEqual(from)
    expect(level).toBeLessThan(to ?? 101)
  }
  expect(pointsIn(plan).reduce((sum, { take, back }) => sum + take - back, 0)).toBe(102)
  const named = pointsIn(plan).flatMap(({ toward = [] }) => toward)
  expect(named.length).toBeGreaterThan(3)
  expect(new Set(named.map(({ id }) => id)).size).toBe(named.length)
  expect(named.every(({ id }) => game.tree?.nodes[String(id)]?.kind !== 'small')).toBe(true)
})
