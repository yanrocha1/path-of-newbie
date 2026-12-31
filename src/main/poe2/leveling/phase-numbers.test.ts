import { expect, it } from 'vitest'
import { begunPhaseChange, nextPhaseChange } from '../../../shared/poe2/live/phase-change'
import { buildOf, data, planOf, pointsIn, readsGame, walk } from './guide-from-files.test-support'

readsGame()

const idOf = (key: string): number => data.nodes.get(key)!.id
const phasesOf = (trees: readonly (readonly [number, readonly string[]])[]) =>
  buildOf(
    'Monk3',
    trees.map(([level, points]) => ({ level, points, skills: [['Ice Strike']] }))
  )

it('counts a change of phase by the guide when the phase before marks more than fits', () => {
  const road = walk('Monk', 130)
  const build = phasesOf([
    [1, road.slice(0, 77)],
    [65, road.slice(0, 113)],
    [80, [...road.slice(0, 105), ...road.slice(113)]]
  ])
  const late = pointsIn(planOf(build)).filter(({ level }) => level! >= 80)
  expect(late).toMatchObject([{ level: 80, take: 17, back: 8 }])
  expect(late).toHaveLength(1)
  expect(nextPhaseChange(build, 79)).toMatchObject({ back: 8, taken: 17 })
})

it('takes at least what it gives back, while the next phase has more to take', () => {
  const road = walk('Monk', 160)
  const build = phasesOf([
    [1, road.slice(0, 77)],
    [65, road.slice(0, 113)],
    [80, [...road.slice(0, 72), ...road.slice(113, 158)]]
  ])
  expect(nextPhaseChange(build, 79)).toMatchObject({ back: 41, taken: 45 })
})

it('says in the notice of a phase the numbers of the plan', () => {
  const road = walk('Monk', 130)
  const build = phasesOf([
    [1, road.slice(0, 50)],
    [40, [...road.slice(0, 40), ...road.slice(50, 100)]],
    [65, [...road.slice(0, 30), ...road.slice(50, 130)]]
  ])
  const seen = [null, 45, 50, 60, 100].map(
    (count) => count && new Set(road.slice(0, count).map(idOf))
  )
  let compared = 0
  for (const level of [38, 40, 42, 63, 65, 67]) {
    for (const taken of seen) {
      const plan = planOf(build, level, undefined, { taken: taken || null })
      const held = taken ? [...taken] : null
      for (const change of [
        nextPhaseChange(build, level, held, plan),
        begunPhaseChange(build, level, held, plan)
      ]) {
        const step = pointsIn(plan).find(
          ({ id, state }) => id === `points/${change?.stage.key}` && state !== 'seen'
        )
        if (change) {
          expect([level, change.back, change.taken]).toEqual([
            level,
            step?.back ?? 0,
            step?.take ?? 0
          ])
          compared += Number(step !== undefined)
        }
      }
    }
  }
  expect(compared).toBeGreaterThan(20)
})
