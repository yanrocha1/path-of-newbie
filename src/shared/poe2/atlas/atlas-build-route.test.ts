import { describe, expect, it } from 'vitest'
import {
  ATLAS_CLEAR,
  ATLAS_COMPANY,
  ATLAS_DAMAGE,
  ATLAS_GOALS,
  ATLAS_SURVIVAL,
  planSteps,
  pointsUsed,
  routeForBuild,
  type AtlasBuildProfile,
  type AtlasBuildRoute,
  type AtlasGoal,
  type AtlasSegment,
  type AtlasStep
} from '.'
import { stepsProblem } from './atlas-steps-check'
import { madeUpAtlas } from './made-up-atlas.test-fixture'

const { trees, segments } = madeUpAtlas()
const tree = trees[0]!
const NOBODY: AtlasBuildProfile = {
  damage: null,
  defence: null,
  clear: null,
  survival: null,
  company: null
}
const FRESH = { placed: [], options: {} }

const route = (
  profile: Partial<AtlasBuildProfile>,
  goals: readonly AtlasGoal[],
  now: Parameters<typeof routeForBuild>[4] = FRESH
): AtlasBuildRoute => routeForBuild(tree, segments, { ...NOBODY, ...profile }, goals, now)

const chosen = ({ plan }: AtlasBuildRoute): readonly (string | undefined)[] =>
  plan?.parts.map(({ title }) => title?.text) ?? []
const whyOut = (made: AtlasBuildRoute, id: string): unknown =>
  made.left.find(({ segment }) => segment.id === id)?.why

describe('a route for one build', () => {
  it('is always connected, within the total and without repeats, whoever asks', () => {
    let made = 0
    for (const damage of [null, ...ATLAS_DAMAGE]) {
      for (const clear of [null, ...ATLAS_CLEAR]) {
        for (const survival of [null, ...ATLAS_SURVIVAL]) {
          for (const company of [null, ...ATLAS_COMPANY]) {
            for (const goals of [...ATLAS_GOALS.map((goal) => [goal]), ATLAS_GOALS]) {
              for (const placed of [[], [101, 102, 103, 601], [301, 302, 303, 304, 305, 306]]) {
                const { plan, spare, left, open } = route(
                  { damage, clear, survival, company },
                  goals,
                  { placed, options: {} }
                )
                const steps = planSteps(plan)
                const points = steps.map(({ point }) => point)
                // Only the option of a placed point is worth saying again.
                const again = steps.filter(({ point }) => placed.includes(point))
                expect(again.every(({ option }) => option !== undefined)).toBe(true)
                expect(new Set(points).size).toBe(points.length)
                expect(spare).toBe(tree.points - pointsUsed(tree, [...placed, ...points]))
                expect(spare).toBeGreaterThanOrEqual(0)
                expect((plan?.parts.length ?? 0) + left.length + open.length).toBe(segments.length)
                if (plan) {
                  expect(stepsProblem(tree, steps, placed)).toBeNull()
                  made++
                }
              }
            }
          }
        }
      }
    }
    expect(made).toBeGreaterThan(500)
  })

  it('changes with the person, and says what each stretch is there for', () => {
    const fast = route({ clear: 'fast', company: 'solo' }, ['currency'])
    expect(chosen(fast)).toEqual(['Coins', 'Fast coins'])
    expect(fast.plan?.parts[1]?.why).toEqual([
      { rule: 'goal', value: 'currency' },
      { rule: 'clear', value: 'fast' }
    ])
    const slow = route({ clear: 'slow', company: 'group' }, ['currency'])
    expect(chosen(slow)).toEqual(['Shared maps', 'Coins'])
    expect(whyOut(slow, 'fast-coins')).toEqual({ rule: 'clear' })
    expect(whyOut(slow, 'hard-fights')).toEqual({ rule: 'goal' })
  })

  it('follows the order of the goals', () => {
    const hardy = { damage: 'fire', survival: 'sturdy' } as const
    expect(chosen(route(hardy, ['bosses', 'safety']))).toEqual(['Secret Boss hunt', 'Calm start'])
    expect(chosen(route(hardy, ['safety', 'bosses']))).toEqual(['Calm start', 'Secret Boss hunt'])
  })

  it('leaves to the person what it cannot tell, instead of guessing', () => {
    const { open, left, plan } = route({}, ['currency', 'bosses'])
    expect(open.map(({ segment, ask }) => [segment.id, ask])).toEqual([
      ['fast-coins', 'clear'],
      ['hard-fights', 'damage'],
      ['shared-maps', 'company'],
      ['nobody-knows', null]
    ])
    expect(left.map(({ segment }) => segment.id)).toEqual(['calm-start'])
    expect(plan?.parts).toHaveLength(1)
    // A clear no needs no other answer.
    expect(whyOut(route({ damage: 'chaos' }, ['bosses']), 'hard-fights')).toEqual({
      rule: 'damage'
    })
  })

  it('keeps the words, options and questions of the package, and marks what is only on the way', () => {
    const { plan } = route({ clear: 'fast' }, ['currency'])
    expect(plan?.parts[1]?.steps).toEqual([
      { point: 301, onTheWay: true },
      { point: 302, onTheWay: true },
      { point: 303, onTheWay: true },
      {
        point: 304,
        option: 'more',
        reason: { text: 'Only pays off when you kill fast', safe: true },
        gate: { text: 'Were your last maps calm?', safe: true }
      }
    ])
  })

  it('says when the points end, when another option was chosen and when all is placed', () => {
    const arms = [5, 6].flatMap((arm) => [1, 2, 3, 4, 5, 6].map((place) => arm * 100 + place))
    const few = route({ clear: 'fast' }, ['currency'], { placed: arms, options: {} })
    expect(chosen(few)).toEqual(['Coins'])
    expect(whyOut(few, 'fast-coins')).toEqual({ rule: 'points', needs: 4 })
    expect(few.spare).toBe(0)
    const placed = [201, 202, 203, 204]
    const other = { placed, options: { 204: 'safer' } }
    expect(whyOut(route({}, ['currency'], other), 'coins')).toEqual({ rule: 'option' })
    const same = { placed, options: { 204: 'more' } }
    expect(whyOut(route({}, ['currency'], same), 'coins')).toEqual({ rule: 'placed' })
  })

  describe('the option a stretch asks for', () => {
    const own = (id: string, goal: AtlasGoal, ...steps: AtlasStep[]): AtlasSegment => ({
      id,
      tree: 'main',
      fit: { goals: [goal] },
      steps
    })
    const because = { text: 'Pays more', safe: true as const }
    const pays = { point: 104, option: 'more', reason: because }
    const made = (segments: readonly AtlasSegment[], placed: readonly number[] = []) =>
      routeForBuild(tree, segments, NOBODY, ['gear', 'currency'], { placed, options: {} })

    it('is told when another stretch already went through the point', () => {
      const through = own('through', 'gear', { point: 105 })
      const { plan, left } = made([through, own('pays', 'currency', pays, { point: 106 })])
      expect(plan?.parts.map(({ steps }) => steps)).toEqual([
        [
          { point: 101, onTheWay: true },
          { point: 102, onTheWay: true },
          { point: 103, onTheWay: true },
          pays,
          { point: 105 }
        ],
        [{ point: 106 }]
      ])
      expect(left).toEqual([])
    })

    it('is told in the other part when the stretch has nothing else, and says where it went', () => {
      const alone = made([own('through', 'gear', { point: 105 }), own('pays', 'currency', pays)])
      expect(alone.plan?.parts).toHaveLength(1)
      expect(planSteps(alone.plan)).toContainEqual(pays)
      expect(whyOut(alone, 'pays')).toEqual({ rule: 'joined' })
    })

    it('is told when the point was placed and nobody said with which option', () => {
      const { plan, left, spare } = made([own('pays', 'currency', pays)], [101, 102, 103, 104])
      expect(planSteps(plan)).toEqual([pays])
      expect(left).toEqual([])
      expect(spare).toBe(12)
    })

    it('is not changed by a stretch that wants another', () => {
      const other = own('other', 'currency', { point: 104, option: 'safer' })
      const both = made([own('pays', 'gear', pays), other])
      expect(planSteps(both.plan)).toContainEqual(pays)
      expect(whyOut(both, 'other')).toEqual({ rule: 'option' })
    })
  })

  it('has no points to spare, and says how many are too many, when the total went down', () => {
    const smaller = { ...tree, points: 3 }
    const placed = [101, 102, 103, 104]
    const { spare, over } = routeForBuild(smaller, segments, NOBODY, ['currency'], {
      placed,
      options: {}
    })
    expect({ spare, over }).toEqual({ spare: 0, over: 1 })
  })
})
