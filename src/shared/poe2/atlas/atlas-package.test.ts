import { describe, expect, it } from 'vitest'
import { readAtlasPackage } from '.'
import { madeUpAtlas, madeUpAtlasFile } from './made-up-atlas.test-fixture'

type File = ReturnType<typeof madeUpAtlasFile>

/** The problem of the made-up file after one change. */
function problemOf(change: (file: File) => void): string | null {
  const file = madeUpAtlasFile()
  change(file)
  const read = readAtlasPackage(JSON.stringify(file))
  return read.ok ? null : read.problem
}

const nodesOf = (file: File): Record<string, unknown>[] => file.trees[0]!.nodes

describe('the Atlas file', () => {
  it('is read with every edge on both ends and neighbours at the distance the map draws', () => {
    const { trees, routes, segments } = madeUpAtlas()
    const nodes = trees[0]!.nodes
    expect(trees.map(({ id, starts, points }) => [id, starts, points])).toEqual([
      ['main', [1], 16],
      ['test-ritual', [1], 4]
    ])
    expect(nodes['102']?.edges.toSorted()).toEqual([101, 103])
    expect(nodes['109']?.edges.toSorted()).toEqual([108, 209, 609])
    const { x, y } = nodes['101']!
    expect(Math.hypot(x, y)).toBeGreaterThan(200)
    expect([routes.length, segments.length]).toEqual([1, 6])
  })

  it.each<[string, (file: File) => void]>([
    ['format', (file) => (file.format = 'other')],
    ['file: unknown field "script"', (file) => (file.script = 'x')],
    ['source', (file) => delete file.source],
    ['language', (file) => (file.language = 'en" onload="x')],
    ['trees: main is there twice', (file) => file.trees.push(file.trees[0]!)],
    ['trees: exactly one', (file) => (file.trees[0]!.kind = 'mechanic')],
    ['trees[0].points', (file) => (file.trees[0]!.points = 0)],
    ['trees[0].nodes: no point has the kind "start"', (file) => (nodesOf(file)[0]!.kind = 'small')],
    ['trees[0].nodes: 101 is there twice', (file) => (nodesOf(file)[2]!.id = 101)],
    ['trees[0].nodes[1].id', (file) => (nodesOf(file)[1]!.id = '101')],
    ['trees[0].nodes[1].x', (file) => (nodesOf(file)[1]!.x = null)],
    ['trees[0].nodes[1].kind', (file) => (nodesOf(file)[1]!.kind = 'boss')],
    ['trees[0].nodes[1].edges: 7777 goes', (file) => (nodesOf(file)[1]!.edges = [7777])],
    ['trees[0].nodes[1].edges: 101 goes to itself', (file) => (nodesOf(file)[1]!.edges = [101])],
    ['trees[0].nodes[1].icon', (file) => (nodesOf(file)[1]!.icon = 'https://a.b/c.png')],
    ['trees[0].nodes[1].icon', (file) => (nodesOf(file)[1]!.icon = '../../secret')],
    ['trees[0].nodes[1].iconTells', (file) => (nodesOf(file)[1]!.iconTells = 'yes')],
    ['trees[0].nodes[1].name', (file) => (nodesOf(file)[1]!.name = { text: 'a', safe: 'yes' })],
    ['trees[0].nodes[1].name', (file) => (nodesOf(file)[1]!.name = { text: 'a', neutro: 'b' })],
    ['trees[0].nodes[1].effects[0]', (file) => (nodesOf(file)[1]!.effects = ['a'.repeat(601)])],
    ['routes[0].tree', (file) => (file.routes[0]!.tree = 'constructor')],
    ['segments[0].steps', (file) => (file.segments[0]!.steps = [{ point: 7777 }])],
    ['segments[0].steps', (file) => (file.segments[0]!.steps = [{ point: 104, option: 'no' }])],
    ['segments[0].fit.goals[0]', (file) => (file.segments[0]!.fit = { goals: ['fun'] })],
    ['segments[0].fit.goals', (file) => (file.segments[0]!.fit = { goals: [] })]
  ])('is refused, saying where: %s', (where, change) => {
    expect(problemOf(change)).toContain(where)
  })

  it.each([
    '<img src=x onerror=alert(1)>',
    '</span>',
    'javascript:alert(1)',
    'hello ${process.env}',
    'two\nlines',
    'a\u202eb',
    'two\u2028lines',
    'two\u2029lines'
  ])('refuses code in a text: %j', (text) => {
    expect(problemOf((file) => (nodesOf(file)[1]!.name = text))).toContain('code or control')
  })

  it('takes the signs a game text does have', () => {
    const text = 'Less than <10% & "20–30%" (+1 to Level): {0} → 5 > 3'
    expect(problemOf((file) => (nodesOf(file)[1]!.name = text))).toBeNull()
  })

  it('refuses a ready route that is loose, repeats an unknown option or passes the total', () => {
    const steps = (points: number[]): object[] => points.map((point) => ({ point }))
    const withSteps = (points: number[]) => {
      return (file: File) => (file.routes[0]!.parts = [{ steps: steps(points) }])
    }
    expect(problemOf(withSteps([102]))).toContain('not-connected 102')
    const arms = [1, 2, 3].flatMap((arm) => [1, 2, 3, 4, 5, 6].map((place) => arm * 100 + place))
    expect(problemOf(withSteps(arms))).toContain('too-many-points')
    expect(problemOf(withSteps([]))).toContain('empty')
    const twice = [...steps([101, 102, 103]), { point: 104, option: 'more' }]
    const again = { point: 104, option: 'safer' }
    expect(
      problemOf((file) => (file.routes[0]!.parts = [{ steps: twice }, { steps: [again] }]))
    ).toContain('repeated-points 104')
  })

  it('refuses places the map cannot draw: a number too small has no scale', () => {
    const twoPoints = (x: number, far = 0) => {
      return (file: File) => {
        file.routes = []
        file.segments = []
        file.trees[0]!.nodes = [
          { id: 1, x: 0, y: far, kind: 'start', name: 'a', edges: [2] },
          { id: 2, x, y: far, kind: 'small', name: 'b', edges: [] }
        ]
      }
    }
    // The scale comes from both places, so one alone would quietly become 0.
    const damaged = problemOf((file) => (nodesOf(file)[1]!.y = 1e-310))
    expect(damaged).toContain('trees[0].nodes[1].y: is too close to 0')
    // What a sine leaves where a zero was meant.
    expect(problemOf((file) => (nodesOf(file)[1]!.y = 1.2e-16))).toBeNull()
    expect(problemOf(twoPoints(1e-310))).toContain('trees[0].nodes[1].x')
    expect(problemOf(twoPoints(1e-3, 1_000_000))).toContain('trees[0].nodes[0]: its place')
    expect(problemOf(twoPoints(0.5))).toBeNull()
  })

  it('refuses what is not JSON or not an object', () => {
    for (const text of ['', '{', '[]', 'null', '7']) {
      expect(readAtlasPackage(text).ok).toBe(false)
    }
  })
})
