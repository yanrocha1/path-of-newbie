import { expect, it } from 'vitest'
import { guideActs, LEVELING_ACTS } from '../../../shared/poe2/leveling'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { guideGameReader } from './guide-game'
import { pretendGuide } from './leveling-pretend.test-support'

const readGame = guideGameReader(getPobEngineResourcePaths().pobRoot)
const nodes = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, at) => from + at)

async function pointsOf(...stages: readonly (readonly [string, readonly number[]])[]) {
  const { build } = pretendGuide(
    stages.map(([title, points]) => ({ title, nodes: points, gems: [] }))
  )
  const acts = guideActs(build, { ...(await readGame()), isFree: () => false })
  return LEVELING_ACTS.flatMap((act) =>
    (acts[act].points ?? []).map(({ level, take, back }) => [act, level, take, back])
  )
}

it('asks in each act only for the points somebody can have by its end', async () => {
  // The same tree from the first level on, and another one with the other weapon.
  const bow = nodes(101, 56)
  const daggers = nodes(301, 60)
  expect(await pointsOf(['Level 1', bow], ['Level 5', bow], ['Level 45', daggers])).toEqual([
    // Thirteen of the levels and four of the campaign, and so on.
    [1, 14, 17, 0],
    [2, 30, 20, 0],
    [3, 44, 18, 0],
    // The last of the first tree did not fit in it, and nobody gives back what they never had. All that was given back goes to the new one at once, and the rest with the levels.
    [4, 45, 56, 55],
    [4, 47, 4, 0]
  ])
})

it('leaves for the next stage what does not fit in one', async () => {
  expect(await pointsOf(['Level 1', nodes(101, 10)], ['Level 6', nodes(101, 12)])).toEqual([
    [1, 5, 4, 0],
    [1, 11, 8, 0]
  ])
})
