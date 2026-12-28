import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { atlasWithin, planSteps, readAtlasPackage } from '../../../../shared/poe2/atlas'
import { recommendedPlan } from '../../../../shared/poe2/atlas-tools/ready-routes'
import { pointsLeft } from './route-points'

const file = readAtlasPackage(readFileSync('resources/poe2-atlas/en.json', 'utf8'))
if (!file.ok) {
  throw new Error(file.problem)
}
const main = atlasWithin(file.atlas, false)[0]!
const steps = planSteps(recommendedPlan(file.atlas, 'en')).map(({ point }) => point)

it('counts what the person counts: points, and not the ones the game gives', () => {
  expect(steps).toHaveLength(80)
  expect(pointsLeft(main, steps, [])).toBe(75)
  expect(pointsLeft(main, steps, steps.slice(0, 74))).toBe(1)
})
