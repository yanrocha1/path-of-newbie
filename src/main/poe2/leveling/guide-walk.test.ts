import { expect, it } from 'vitest'
import {
  CAMPAIGN,
  guideActs,
  guideBegins,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  withMark,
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

/** Where a point may be new for who said they have none: at the level of a bonus, and for who is late. */
const CHANCES = CAMPAIGN.rewards.flatMap(({ level, gives }) =>
  gives.points && level !== null ? [level, level + 4] : []
)

type Walk = {
  readonly log: 'whole' | 'none'
  /** How many levels after the table each bonus of points is done. */
  readonly delay?: number
  /** One that is never done. */
  readonly skips?: string
  readonly who?: keyof typeof WHO
}
const WITH_POINTS = CAMPAIGN.rewards.filter((one) => one.gives.points && one.level !== null)
const WALKS: readonly Walk[] = (['whole', 'none'] as const).flatMap((log): readonly Walk[] => [
  ...DELAYS.map((delay) => ({ log, delay })),
  ...WITH_POINTS.map(({ id }) => ({ log, skips: id, who: 'onTime' as const }))
])

it.each(WALKS)(
  'leads the person through each level: $log log, $delay late, without $skips',
  (walk) => {
    const { log, delay = 0, skips } = walk
    const { build, trees } = guide()
    const made = { guide: guideActs(build, game), begins: guideBegins(build) }
    const wrong: string[] = []
    let asked = 0
    for (const [who, offset] of Object.entries(WHO).filter(
      ([name]) => name === (walk.who ?? name)
    )) {
      for (const order of ['file', 'nearest'] as const) {
        let marks: LevelingMarks = NO_MARKS
        const seen = new Set<string>()
        /** The most points held when they said they have none left. */
        let refused = -1
        /** The level of the last no. */
        let refusedAt: number | null = null
        for (let level = 1; level <= 100; level += 1) {
          const phase = BEGINS.findLastIndex((from) => from <= level)
          const has = trees[Math.max(0, Math.min(4, phase + offset))]!
          const done = new Set(
            CAMPAIGN.rewards
              .filter((one) => (one.level ?? 66) + (one.gives.points ? delay : 0) <= level)
              .map(({ id }) => id)
              .filter((id) => id !== skips && id !== 'fim-ponto')
          )
          const told =
            log === 'none'
              ? {}
              : {
                  rewards: done,
                  absent: new Set(
                    CAMPAIGN.rewards.map(({ id }) => id).filter((id) => !done.has(id))
                  )
                }
          const spends = level - 1 + 2 * WITH_POINTS.filter(({ id }) => done.has(id)).length
          let held = new Set((order === 'file' ? has.toReversed() : has).slice(0, spends))
          // Who is ahead keeps the tree they chose, once a point of it is not in the one of the level.
          const isAhead = offset > 0 && [...held].some((id) => !trees[phase]!.includes(id))
          const wanted = isAhead ? has : trees[phase]!
          for (let turn = 0; ; turn += 1) {
            const plan: LevelingPlan = makePlan({
              ...made,
              build: 'a',
              path: '',
              edits: NO_EDITS,
              marks,
              isFree: game.isFree,
              said: null,
              person: { ...NOBODY, level, taken: held, ...told }
            })
            // With nothing else to do, the line beside is what they read.
            const next = plan.acts
              .flatMap((act) => act.steps)
              .find(({ id }) => id === (plan.next ?? plan.spare))
            const tell = (what: string): void => {
              wrong.push(`${who}, ${order}, ${level}: ${what} ${JSON.stringify(next)}`)
            }
            const back = [...held].filter((id) => !wanted.includes(id)).length
            const missing = wanted.filter((id) => !held.has(id))
            const take = held.size === 0 ? 0 : Math.min(missing.length, spends - held.size + back)
            if (turn > 90) {
              tell('never ends')
              break
            }
            if (next?.kind === 'bonus') {
              if (log === 'none' || done.has(next.id.slice('bonus/'.length))) {
                tell('sends to a bonus that may be done:')
              }
              // They go and do it: nothing else until then.
              break
            }
            if (!next) {
              // One no holds until there may be another point, and past the campaign to the end, whatever
              // they do after it without saying so.
              const since = refusedAt
              const holds =
                since !== null &&
                (level >= 65
                  ? since >= 65
                  : !CHANCES.some((chance) => chance > since && chance <= level))
              const isTold = log === 'whole' || back > 0 || !holds
              if (isTold && back + take > 0 && held.size > refused) {
                tell(`forgets to give back ${back} and take ${take}, and says`)
              }
              break
            }
            if ((next.level ?? 0) > level && next.kind !== 'ascendancy') {
              tell('asks for what comes later:')
              break
            }
            if (next.kind !== 'points') {
              if (seen.has(next.id)) {
                tell('says again')
                break
              }
              seen.add(next.id)
              marks = withMark(marks, next, true)
              continue
            }
            asked += 1
            if (held.size === 0) {
              // The game shows no point yet, so the plan asks by the level alone.
              break
            }
            if (next.isMaybe && take === 0) {
              if (log === 'whole' || next.take !== 1 || held.size <= refused) {
                tell('asks for a point nobody has:')
                break
              }
              refused = held.size
              refusedAt = level
              marks = withMark(marks, next, true)
              continue
            }
            const isRight =
              log === 'whole' ? next.take === take : next.take > 0 && next.take <= take
            if (
              next.back !== back ||
              !(isRight || back > 0) ||
              next.take > take ||
              back + take === 0
            ) {
              tell(`should give back ${back} and take ${take}, and says`)
              break
            }
            held = new Set([
              ...[...held].filter((id) => wanted.includes(id)),
              ...(order === 'file' ? missing.toReversed() : missing).slice(0, next.take)
            ])
          }
        }
      }
    }
    expect(wrong).toEqual([])
    // One that is never done waits as the next step in all of its act.
    expect(asked).toBeGreaterThan(skips ? -1 : 20)
  }
)
