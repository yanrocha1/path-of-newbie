import { beforeAll } from 'vitest'
import { reachOf, type Poe2Build } from '../../../shared/poe2/build'
import {
  guideActs,
  guideBegins,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  type GameOfGuide,
  type LevelingPerson,
  type LevelingPlan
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
export let data: PlannerGameData
export let game: GameOfGuide
export const readsGame = (): void =>
  beforeAll(async () => {
    data = await plannerGameDataReader(pobRoot)()
    const tree = await new CompactTreeReader(treesDir).read('1_0')
    game = { ...(await guideGameReader(pobRoot)()), tree }
  })

export type Skill = readonly [string, ...string[]]
/** A point by its name in the file, with the set of weapons it is of. */
export type Passive = string | { readonly id: string; readonly weapon_set: 1 | 2 }
export type Phase = {
  level: number
  /** The first ones out of where the class begins, or those named. */
  points: number | readonly Passive[]
  skills: readonly Skill[]
  pieces?: object[]
}

/** The first points out of where a class begins. */
export function walk(className: string, count: number): string[] {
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

const countOf = (points: Phase['points']): number =>
  typeof points === 'number' ? points : points.length

export function buildOf(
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
        passives: typeof points === 'number' ? walk(className, points) : points,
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
    points: countOf(points),
    used: true
  }))
  return parsePob2Xml(xml, {
    kind: 'planner',
    importedAt: '2026-12-25T00:00:00.000Z',
    fileName: 'invented.build',
    plan,
    parts,
    reach: reachOf({ level: 1, points: countOf(phases.at(-1)!.points), lastLevel: null })
  })
}

export const planOf = (
  build: Poe2Build,
  level: number | null = null,
  marks = NO_MARKS,
  person: Partial<LevelingPerson> = {}
): LevelingPlan =>
  makePlan({
    build: 'a',
    path: '',
    guide: guideActs(build, game),
    begins: guideBegins(build),
    edits: NO_EDITS,
    marks,
    person: { ...NOBODY, level, ...person },
    isFree: game.isFree,
    said: null
  })
export const stepsOf = ({ acts }: LevelingPlan) =>
  acts.flatMap(({ steps }) => steps.filter(({ from }) => from === 'guide'))
export const pointsIn = (plan: LevelingPlan) =>
  stepsOf(plan).flatMap((step) => (step.kind === 'points' ? [step] : []))
