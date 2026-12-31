import { expect, it } from 'vitest'
import {
  CAMPAIGN,
  guideActs,
  guideBegins,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  type LevelingMarks,
  type LevelingPlan
} from '../../../shared/poe2/leveling'
import { buildOf, data, game, readsGame, walk, type Skill } from './guide-from-files.test-support'

readsGame()

const BEGINS = [1, 16, 42, 66, 80]
const WHO = { onTime: 0, late: -1, ahead: 1 } as const
/** How many levels after the table each bonus of points is done; never, for the last. */
const DELAYS = [0, 1, 2, 3, 5, Infinity]
const helm = (name: string, from: number): object => ({
  inventory_id: 'Helm1',
  additional_text: name,
  level_interval: [from, 100]
})

/** Five phases: 42 leaves 36 points for a new branch, 66 leaves 12 of the beginning, and 80 brings them
 *  back. The files name the farthest points of each phase first. */
function guide() {
  const road = walk('Monk', 170)
  const trees = [
    road.slice(0, 24),
    road.slice(0, 50),
    [...road.slice(0, 14), ...road.slice(90, 150)],
    [...road.slice(12, 14), ...road.slice(60, 90), ...road.slice(90, 150)],
    [...road.slice(0, 14), ...road.slice(50, 60), ...road.slice(60, 151)]
  ]
  const skills: Skill[][] = [
    [['Falling Thunder', 'Rapid Attacks I']],
    [['Tempest Bell'], ['Falling Thunder', 'Rapid Attacks I']],
    [['Ice Strike', 'Rapid Attacks II']],
    [['Ice Strike', 'Rapid Attacks II', 'Ice Bite I']],
    [['Ice Strike', 'Rapid Attacks II', 'Ice Bite I'], ['Herald of Ice']]
  ]
  const helms = ['Rusted Greathelm', 'Soldier Greathelm', 'Elite Greathelm']
  const build = buildOf(
    'Monk3',
    trees.map((points, at) => ({
      level: BEGINS[at]!,
      points: points.toReversed(),
      skills: skills[at]!,
      pieces: [helm(helms[Math.min(at, 2)]!, BEGINS[at]!)]
    }))
  )
  const idOf = (key: string): number => data.nodes.get(key)!.id
  return { build, trees: trees.map((keys) => keys.map(idOf)) }
}

it.each(DELAYS)(
  'leads the person through each level, late or not, with bonuses done %i later',
  (delay) => {
    const { build, trees } = guide()
    const made = { guide: guideActs(build, game), begins: guideBegins(build) }
    const planAt = (
      level: number,
      taken: ReadonlySet<number>,
      marks: LevelingMarks
    ): LevelingPlan =>
      makePlan({
        ...made,
        build: 'a',
        path: '',
        edits: NO_EDITS,
        marks,
        isFree: game.isFree,
        said: null,
        person: { ...NOBODY, level, taken }
      })
    const wrong: string[] = []
    let asked = 0
    for (const [who, offset] of Object.entries(WHO)) {
      for (const order of ['file', 'nearest'] as const) {
        const steps: Record<string, true> = {}
        const seen = new Set<string>()
        for (let level = 1; level <= 100; level += 1) {
          const phase = BEGINS.findLastIndex((from) => from <= level)
          const has = trees[Math.max(0, Math.min(4, phase + offset))]!
          const bonuses = CAMPAIGN.rewards.filter(
            (one) => one.gives.points && one.level !== null && one.level + delay <= level
          )
          bonuses.forEach(({ id }) => (steps[`bonus/${id}`] = true))
          const spends = level - 1 + 2 * bonuses.length
          let held = new Set((order === 'file' ? has.toReversed() : has).slice(0, spends))
          // Who is ahead keeps the tree they chose, once a point of it is not in the one of the level.
          const isAhead = offset > 0 && [...held].some((id) => !trees[phase]!.includes(id))
          const wanted = isAhead ? has : trees[phase]!
          for (let turn = 0; ; turn += 1) {
            const plan = planAt(level, held, { ...NO_MARKS, steps })
            const next = plan.acts.flatMap((act) => act.steps).find(({ id }) => id === plan.next)
            const tell = (what: string): void => {
              wrong.push(`${who}, ${order}, ${level}: ${what} ${JSON.stringify(next)}`)
            }
            const back = [...held].filter((id) => !wanted.includes(id)).length
            const missing = wanted.filter((id) => !held.has(id))
            const take = held.size === 0 ? 0 : Math.min(missing.length, spends - held.size + back)
            if (turn > 40) {
              tell('never ends')
              break
            }
            if (!next || (next.level ?? 0) > level) {
              if (back + take > 0) {
                tell(`forgets to give back ${back} and take ${take}, and says`)
              }
              break
            }
            if (next.kind === 'bonus' && next.gains.includes('points')) {
              // They go and do it: nothing to spend until then.
              break
            }
            if (next.kind !== 'points') {
              if (seen.has(next.id)) {
                tell('says again')
                break
              }
              seen.add(next.id)
              steps[next.id] = true
              continue
            }
            asked += 1
            if (held.size === 0) {
              // The game shows no point yet, so the plan asks by the level alone.
              break
            }
            if (next.back !== back || next.take !== take || back + take === 0) {
              tell(`should give back ${back} and take ${take}, and says`)
              break
            }
            held = new Set([
              ...[...held].filter((id) => wanted.includes(id)),
              ...(order === 'file' ? missing.toReversed() : missing).slice(0, take)
            ])
          }
        }
      }
    }
    expect(wrong).toEqual([])
    // Of who is late alone, each of dozens of levels has something to change or to take.
    expect(asked).toBeGreaterThan(50)
  }
)
