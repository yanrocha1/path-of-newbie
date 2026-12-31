import { expect, it } from 'vitest'
import { CAMPAIGN, type LevelingPlan } from '../../../shared/poe2/leveling'
import { begunPhaseChange, nextPhaseChange } from '../../../shared/poe2/live/phase-change'
import { buildOf, data, planOf, pointsIn, readsGame, walk } from './guide-from-files.test-support'

readsGame()

const WITH_POINTS = CAMPAIGN.rewards.filter((one) => one.gives.points && one.level !== null)
/** The bonuses done by a level, as the log of the game tells them. */
const doneAt = (level: number) =>
  WITH_POINTS.filter((one) => one.level! <= level).map(({ id }) => id)
const pointsAt = (level: number): number => level - 1 + 2 * doneAt(level).length

type Range = readonly [number, number]
type Guide = readonly (readonly [level: number, ...Range[]])[]
const guide = (phases: Guide) => {
  const road = walk('Monk', 170)
  return buildOf(
    'Monk3',
    phases.map(([level, ...ranges]) => ({
      level,
      points: ranges.flatMap(([from, to]) => road.slice(from, to)),
      skills: [['Ice Strike']]
    }))
  )
}

const GUIDES: Readonly<Record<string, Guide>> = {
  'the last one leaves 8': [
    [1, [0, 45]],
    [40, [0, 77]],
    [65, [0, 113]],
    [80, [0, 105], [113, 130]]
  ],
  'each one leaves some': [
    [1, [0, 50]],
    [40, [0, 40], [50, 100]],
    [65, [0, 30], [50, 130]]
  ],
  'another tree in the middle, and the first ones come back': [
    [1, [0, 24]],
    [16, [0, 50]],
    [42, [0, 14], [90, 150]],
    [66, [12, 14], [60, 150]],
    [80, [0, 14], [50, 151]]
  ],
  'only grows': [
    [1, [0, 20]],
    [30, [0, 60]],
    [55, [0, 90]],
    [75, [0, 120]]
  ],
  'marks more than fits': [
    [1, [0, 77]],
    [65, [0, 113]],
    [80, [0, 72], [113, 158]]
  ]
}

/** The points of a phase the person took, in the order they took them. */
const ORDERS = {
  'as the guide draws them': (now: readonly number[]) => now,
  'first those that leave': (now: readonly number[], next: ReadonlySet<number>) => [
    ...now.filter((id) => !next.has(id)),
    ...now.filter((id) => next.has(id))
  ],
  'last those that leave': (now: readonly number[], next: ReadonlySet<number>) => [
    ...now.filter((id) => next.has(id)),
    ...now.filter((id) => !next.has(id))
  ]
}

/** Points left to spend, and whether the log tells which bonuses were taken. */
const CASES = [0, 1, 6].flatMap((spare) => [[spare, true] as const, [spare, false] as const])

const asked = (plan: LevelingPlan) =>
  pointsIn(plan).filter(({ state }) => state === 'now' || state === 'later')

it.each(Object.entries(GUIDES))('never gives back a point nobody has: %s', (_, phases) => {
  const build = guide(phases)
  const road = walk('Monk', 170).map((key) => data.nodes.get(key)!.id)
  const trees = phases.map(([, ...ranges]) => ranges.flatMap(([from, to]) => road.slice(from, to)))
  const wrong: string[] = []
  let compared = 0
  phases.slice(1).forEach(([begins], at) => {
    const [now, next] = [trees[at]!, new Set(trees[at + 1])]
    for (const level of [begins - 2, begins - 1, begins, begins + 1]) {
      const [has, will] = [pointsAt(level), pointsAt(Math.max(level, begins))]
      for (const [name, order] of Object.entries(ORDERS)) {
        for (const [spare, isTold] of CASES) {
          const done = doneAt(level)
          const told = isTold && {
            rewards: new Set(done),
            absent: new Set(CAMPAIGN.rewards.map(({ id }) => id).filter((id) => !done.includes(id)))
          }
          const held = order(now, next).slice(0, has - spare)
          const plan = planOf(build, level, undefined, {
            taken: new Set(held),
            ...told
          })
          const change =
            level < begins
              ? nextPhaseChange(build, level, held, plan)
              : begunPhaseChange(build, level, held, plan)
          const back = held.filter((id) => !next.has(id)).length
          const missing = [...next].filter((id) => !held.includes(id)).length
          const most = Math.min(missing, will - held.length + back)
          const steps = asked(plan).filter((step) => (step.level ?? 0) <= Math.max(level, begins))
          const sum = (of: 'back' | 'take'): number => steps.reduce((all, one) => all + one[of], 0)
          const seen = JSON.stringify({ level, name, spare, held: held.length, back, most })
          const said = JSON.stringify([
            change && [change.back, change.taken],
            steps.map((one) => [one.id, one.level, one.back, one.take])
          ])
          if ((change?.back ?? 0) !== back || sum('back') !== back) {
            wrong.push(`${seen} gives back ${said}`)
          }
          if ((change?.taken ?? 0) > most || sum('take') > most) {
            wrong.push(`${seen} takes too many ${said}`)
          }
          // A phase that only grows asks by the end of the act.
          const isExact = isTold && now.some((id) => !next.has(id))
          if (isExact && sum('take') !== most) {
            wrong.push(`${seen} takes ${said}`)
          }
          const ofStage = steps
            .filter(({ id }) => id.startsWith(`points/${change?.stage.key}`))
            .filter(({ id }) => !/\/(?:rest|maybe)$/.test(id))
          if ((change?.taken ?? 0) !== ofStage.reduce((all, one) => all + one.take, 0)) {
            wrong.push(`${seen} differs from the plan ${said}`)
          }
          compared += 1
        }
      }
    }
  })
  expect(wrong).toEqual([])
  expect(compared).toBe((phases.length - 1) * 4 * 3 * CASES.length)
})

it('says the same in the notice and in the plan with no point read from the game', () => {
  for (const [name, phases] of Object.entries(GUIDES)) {
    const build = guide(phases)
    for (const [begins] of phases.slice(1)) {
      for (const level of [begins - 2, begins - 1, begins, begins + 1]) {
        const plan = planOf(build, level)
        const change =
          level < begins
            ? nextPhaseChange(build, level, null, plan)
            : begunPhaseChange(build, level, null, plan)
        const step = asked(plan).find(({ id }) => id.startsWith(`points/${change?.stage.key}`))
        const isDue = step && (step.level ?? 0) <= Math.max(level, begins)
        expect([name, level, change?.back ?? 0, change?.taken ?? 0]).toEqual([
          name,
          level,
          isDue ? step.back : 0,
          isDue ? step.take : 0
        ])
      }
    }
  }
})

it('gives back in a change far away only what is there or what the plan asks for before it', () => {
  const road = walk('Monk', 170).map((key) => data.nodes.get(key)!.id)
  let compared = 0
  for (const phases of Object.values(GUIDES)) {
    const build = guide(phases)
    for (let level = 3; level <= 78; level += 5) {
      const at = phases.findLastIndex(([begins]) => begins <= level)
      const mine = phases[at]!.slice(1).flatMap((one) => road.slice(...(one as Range)))
      const held = mine.slice(0, pointsAt(level))
      let has = held.length
      for (const step of asked(planOf(build, level, undefined, { taken: new Set(held) }))) {
        expect(step.back).toBeLessThanOrEqual(has)
        has += step.take - step.back
        // The end of the campaign may give one more, and nobody knows if it did.
        expect([level, step.id, has <= pointsAt(step.level!) + 1]).toEqual([level, step.id, true])
        compared += 1
      }
      // Nothing of the last tree is forgotten, but for what no level gives.
      const whole = phases
        .at(-1)!
        .slice(1)
        .reduce((sum: number, one) => sum + (one as Range)[1] - (one as Range)[0], 0)
      expect([level, has >= Math.min(whole, pointsAt(100))]).toEqual([level, true])
    }
  }
  expect(compared).toBeGreaterThan(150)
})
