import { expect, it } from 'vitest'
import { planSteps, routeForBuild, type AtlasGraph, type AtlasSegment } from '.'

const POINTS = 1500
const SEGMENTS = 200

/** Invented: a grid of small points whose edge lists count how often they are read. */
function countedGrid(): { tree: AtlasGraph; reads: () => number } {
  const WIDTH = 50
  let reads = 0
  const nodes = Array.from({ length: POINTS }, (_, id) => {
    const edges = [
      id % WIDTH > 0 ? id - 1 : -1,
      id % WIDTH < WIDTH - 1 ? id + 1 : -1,
      id - WIDTH,
      id + WIDTH
    ].filter((other) => other >= 0 && other < POINTS)
    return {
      id,
      point: id === 0 ? ('start' as const) : ('small' as const),
      options: [],
      get edges() {
        reads += 1
        return edges
      }
    }
  })
  return {
    tree: { id: 'grid', points: 1000, starts: [0], nodes: Object.fromEntries(nodes.entries()) },
    reads: () => reads
  }
}

// Review of 451acdc3: 1500 points and 200 stretches searched the tree again for every step of every
// stretch in every round, and froze the screen for 18 to 24 seconds.
it('reads each point of the tree once, however many stretches there are', () => {
  const { tree, reads } = countedGrid()
  const segments = Array.from({ length: SEGMENTS }, (_, index): AtlasSegment => ({
    id: `s${index}`,
    tree: 'grid',
    fit: { goals: ['currency'] },
    steps: Array.from({ length: 10 }, (__, step) => ({
      point: 1 + ((index * 379 + step * 97) % (POINTS - 1))
    }))
  }))
  const profile = { damage: null, defence: null, clear: null, survival: null, company: null }
  const made = routeForBuild(tree, segments, profile, ['currency'], { placed: [], options: {} })
  expect(planSteps(made.plan).length).toBeGreaterThan(500)
  expect(reads()).toBe(POINTS)
})
