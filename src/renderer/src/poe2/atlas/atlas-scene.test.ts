import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { atlasWithin, planSteps, readAtlasPackage } from '../../../../shared/poe2/atlas'
import { recommendedPlan } from '../../../../shared/poe2/atlas-tools/ready-routes'
import { buildAtlasScene, NUMBERED } from './atlas-scene'
import { pointNumbers, pointsLeft } from './route-points'

const file = readAtlasPackage(readFileSync('resources/poe2-atlas/en.json', 'utf8'))
if (!file.ok) {
  throw new Error(file.problem)
}
const main = atlasWithin(file.atlas, false)[0]!
const steps = planSteps(recommendedPlan(file.atlas, 'en')).map(({ point }) => point)

beforeAll(() => {
  vi.stubGlobal(
    'Path2D',
    class {
      arc(): void {}
      moveTo(): void {}
      lineTo(): void {}
      closePath(): void {}
    }
  )
})
afterAll(() => void vi.unstubAllGlobals())

it('numbers only the next points of the route, and keeps the others lit', () => {
  const placed = steps.slice(0, 3)
  const left = steps.slice(3)
  const scene = buildAtlasScene(main, placed, left, 1, pointNumbers(main, steps))
  const numbered = scene.planned.filter(({ order }) => order !== undefined)
  expect(NUMBERED).toBe(8)
  expect(numbered.map(({ order }) => order).toSorted((a, b) => a! - b!)).toEqual([
    4, 5, 6, 7, 8, 9, 10, 11
  ])
  expect(scene.planned).toHaveLength(left.length)
  // The names are only of those, too: the others would cover the numbers.
  expect(scene.points.filter(({ node }) => node.name !== '').every(({ order }) => order)).toBe(true)
  const withoutRoute = buildAtlasScene(main, placed, [], 1)
  expect(withoutRoute.marked.some(({ node }) => node.name !== '')).toBe(true)
})

it('opens on the whole tree while its points can be told apart', () => {
  const numbers = pointNumbers(main, steps)
  const scene = buildAtlasScene(main, [], steps, 1, numbers)
  expect(scene.used).toEqual(scene.all)
  const far = Object.fromEntries(
    Object.entries(main.nodes).map(([id, node]) => [id, { ...node, x: node.x * 9, y: node.y * 9 }])
  )
  const wide = buildAtlasScene({ ...main, nodes: far }, [], steps, 1, numbers)
  expect(wide.used.minY).toBeGreaterThan(wide.all.minY)
})

it('counts what the person counts: points, and not the ones the game gives', () => {
  expect(steps).toHaveLength(80)
  expect(pointsLeft(main, steps, [])).toBe(75)
  expect(pointsLeft(main, steps, steps.slice(0, 74))).toBe(1)
  const numbers = pointNumbers(main, steps)
  expect(numbers.get(steps[74]!)).toBe(75)
  expect(numbers.get(steps[75]!)).toBeUndefined()
})
