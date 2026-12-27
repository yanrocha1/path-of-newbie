import { describe, expect, it } from 'vitest'
import {
  ATLAS_PLAN_TEXT_LIMIT,
  atlasWithin,
  findAtlasPoints,
  optionsApart,
  pathTo,
  planPartsWithin,
  planSteps,
  pointsUsed,
  readAtlasPackage,
  readPlanText,
  readSuggestedSteps,
  stepsLeft,
  textWithin,
  withoutPoint,
  writePlanText,
  type AtlasPlan
} from '.'
import { madeUpAtlas, madeUpAtlasFile } from './made-up-atlas.test-fixture'

const atlas = madeUpAtlas()
const tree = atlasWithin(atlas, true)[0]!
const closed = atlasWithin(atlas, false)
const [route] = atlas.routes
const plan: AtlasPlan = { ...route!, origin: 'package' }
const planOf = (...points: number[]): AtlasPlan => ({
  tree: 'main',
  name: { text: 'Mine', safe: true },
  origin: 'own',
  parts: [{ steps: points.map((point) => ({ point })) }]
})
const FRESH = { placed: [], options: {} }
const shared = (written: object): string =>
  JSON.stringify({ format: 'path-of-newbie/atlas-plan', tree: 'main', ...written })
const steps = (...points: unknown[]): object => ({
  parts: [{ steps: points.map((point) => ({ point })) }]
})

describe('spoilers off', () => {
  it('leaves no unmarked text in the trees, the parts of a plan or its copy', () => {
    expect(JSON.stringify([atlasWithin(atlas, true), planPartsWithin(plan, true)])).toContain(
      'Secret'
    )
    const parts = planPartsWithin(plan, false)
    const copy = writePlanText(closed[0]!, textWithin(plan.name, false), parts, FRESH)
    expect(JSON.stringify([closed, parts, copy])).not.toContain('Secret')
    expect(findAtlasPoints(closed[0]!, 'secret')).toEqual([])
    expect(findAtlasPoints(tree, 'SECRET bôss 2-').map(({ id }) => id)).toEqual([203, 204, 206])
  })

  it('shows the neutral name when there is one, and says when something is hidden', () => {
    expect(closed[0]!.nodes['103']).toMatchObject({ name: 'Test Area 1', stats: [], hides: true })
    expect(closed[0]!.nodes['106']).toMatchObject({ name: '', stats: [], hides: true })
    expect(closed[0]!.nodes['104']?.requires).toBe('Finish a hard map')
    expect(closed[0]!.nodes['101']?.hides).toBeUndefined()
    expect(closed[1]!.name).toBe('Test mechanic')
  })

  it('tells a hidden question or warning apart from none, so the screen can still stop there', () => {
    const [first, second] = planPartsWithin(plan, false)
    expect(first?.steps.map(({ gate }) => gate)).toEqual([
      null,
      null,
      null,
      'Were your last three maps calm?',
      null
    ])
    expect(second).toMatchObject({ title: '', goal: 'Reach the next area', warning: '' })
    expect(second?.steps[2]?.gate).toBe('')
  })
})

describe('paths and points', () => {
  it('places the points on the way, in order, from what is already there', () => {
    expect(pathTo(tree, [], 103)).toEqual([101, 102, 103])
    expect(pathTo(tree, [101, 102], 103)).toEqual([103])
    const arm = [101, 102, 103, 104, 105, 106, 107, 108, 109]
    // Round the ring is shorter than from the start.
    expect(pathTo(tree, arm, 208)).toEqual([209, 208])
    expect(pathTo(tree, [101], 101)).toEqual([])
    expect(pathTo(tree, [], 9999)).toBeNull()
  })

  it('goes through free points when that costs less, even if it is longer', () => {
    const node = (id: number, point: 'start' | 'free' | 'small', edges: number[]): object => ({
      [id]: { id, point, edges, options: [] }
    })
    const nodes = Object.assign(
      {},
      node(1, 'start', [2, 3]),
      node(2, 'small', [1, 9]),
      node(3, 'free', [1, 4]),
      node(4, 'free', [3, 9]),
      node(9, 'small', [2, 4])
    )
    expect(pathTo({ id: 'small', points: 5, starts: [1], nodes }, [], 9)).toEqual([3, 4, 9])
  })

  it('takes out the points only the removed one held', () => {
    expect(withoutPoint(tree, [101, 102, 103, 201], 102)).toEqual([101, 201])
  })

  it('keeps what never touched the point, even when it was already loose', () => {
    expect(withoutPoint(tree, [202, 203, 204], 204, [201])).toEqual([202, 203])
    expect(withoutPoint(tree, [202, 203, 204], 204)).toEqual([202, 203])
  })

  it('still asks for the option of a placed point', () => {
    const steps = [{ point: 101 }, { point: 104, option: 'more' }, { point: 105, option: 'gone' }]
    const placed = [101, 102, 103, 104, 105]
    expect(stepsLeft(tree, steps, { placed, options: {} })).toEqual([104])
    expect(stepsLeft(tree, steps, { placed, options: { 104: 'safer' } })).toEqual([])
  })

  it('says where the person chose another option than the plan', () => {
    const steps = [{ point: 104, option: 'more' }, { point: 204, option: 'gone' }, { point: 304 }]
    const placed = [104, 204, 304]
    const options = { 104: 'safer', 204: 'safer', 304: 'safer' }
    expect(optionsApart(tree, steps, { placed, options })).toEqual([
      { point: 104, asked: 'more', chosen: 'safer' }
    ])
    expect(optionsApart(tree, steps, { placed, options: { 104: 'more' } })).toEqual([])
    expect(optionsApart(tree, steps, { placed: [], options })).toEqual([])
  })

  it('keeps the order of the plan whatever was placed first, and counts no free point', () => {
    const route = planSteps(planOf(101, 102, 201, 103))
    expect(stepsLeft(tree, route, { placed: [201, 301], options: {} })).toEqual([101, 102, 103])
    expect(pointsUsed(tree, [1, 101, 101, 107, 108])).toBe(2)
  })
})

describe('a plan from outside', () => {
  it('comes back with its parts, options, reasons and questions, but none of it as safe', () => {
    const text = writePlanText(tree, 'Mine', planPartsWithin(plan, true), FRESH)
    const read = readPlanText(tree, text)
    expect(read.ok && planPartsWithin(read.plan, true)).toEqual(planPartsWithin(plan, true))
    expect(read.ok && textWithin(read.plan.name, false)).toBe('')
    expect(read.ok && JSON.stringify(read.plan)).not.toContain('"safe"')
  })

  it.each([
    ['not json', 'unreadable'],
    ['[1,2]', 'unreadable'],
    ['null', 'unreadable'],
    [JSON.stringify({ tree: 'main', ...steps(101) }), 'unreadable'],
    [shared(steps('101')), 'unreadable'],
    [shared(steps(101.5)), 'unreadable'],
    [shared({ parts: [null] }), 'unreadable'],
    [shared({ ...steps(2), tree: 'test-ritual' }), 'other-tree'],
    [shared({ parts: [] }), 'empty'],
    [shared(steps(102, 101)), 'not-connected'],
    [' '.repeat(ATLAS_PLAN_TEXT_LIMIT + 1), 'too-large']
  ])('refuses %#', (text, code) => {
    expect(readPlanText(tree, text)).toEqual({ ok: false, problem: { code } })
  })

  it('counts the points it does not have and the ones past the total', () => {
    expect(readPlanText(tree, shared(steps(101, 7777, 8888)))).toEqual({
      ok: false,
      problem: { code: 'unknown-points', count: 2 }
    })
    const arms = [1, 2, 3].flatMap((arm) => [1, 2, 3, 4, 5, 6].map((place) => arm * 100 + place))
    expect(readPlanText(tree, shared(steps(...arms)))).toEqual({
      ok: false,
      problem: { code: 'too-many-points', count: 2 }
    })
  })

  it('is accepted by this app when it was copied over points already placed', () => {
    const now = { placed: [201, 202, 203, 204], options: { 204: 'safer' } }
    const mine = planOf(205, 206)
    const text = writePlanText(tree, 'Mine', planPartsWithin(mine, true), now)
    const read = readPlanText(tree, text)
    expect(read.ok && planSteps(read.plan)).toEqual([
      { point: 201 },
      { point: 202 },
      { point: 203 },
      { point: 204, option: 'safer' },
      { point: 205 },
      { point: 206 }
    ])
  })

  it.each([
    [250, 600],
    [3000, 600]
  ])('is accepted by this app with %i steps of long texts', (count, letters) => {
    const ids = Array.from({ length: count }, (_, index) => 9_007_199_254_730_000 + index)
    const nodes = ids.map((id, index) => ({
      id,
      x: index,
      y: 0,
      kind: index === 0 ? 'start' : 'choice',
      name: { text: 'P', safe: true },
      edges: index === 0 ? [] : [id - 1],
      options: [{ id: 'o'.repeat(40), name: { text: 'O', safe: true } }]
    }))
    const file = madeUpAtlasFile()
    const long = { ...file, routes: [], segments: [] }
    long.trees = [{ ...file.trees[0]!, points: 3000, nodes }]
    const opened = readAtlasPackage(JSON.stringify(long))
    const [shown] = opened.ok ? atlasWithin(opened.atlas, true) : []
    const said = { text: '"😀'.repeat(letters / 3), safe: true as const }
    const made: AtlasPlan = {
      ...planOf(),
      parts: ids.slice(1).map((point) => ({
        title: said,
        warning: said,
        steps: [{ point, option: 'o'.repeat(40), reason: said, gate: said }]
      }))
    }
    const text = writePlanText(shown!, said.text, planPartsWithin(made, true), FRESH)
    expect(text.length).toBeLessThanOrEqual(ATLAS_PLAN_TEXT_LIMIT)
    const back = readPlanText(shown!, text)
    const read = back.ok ? planSteps(back.plan) : []
    expect(read.map(({ point }) => point)).toEqual(ids.slice(1))
    // No question is lost, whatever was cut.
    expect(read.every(({ gate, option }) => gate?.text && option === 'o'.repeat(40))).toBe(true)
  })

  it('has no code of a hidden name, and still says which option and reads back', () => {
    const file = madeUpAtlasFile()
    const [main] = file.trees
    main!.id = 'secret-boss-tree'
    main!.name = 'Secret Boss tree'
    file.routes = []
    file.segments = []
    for (const node of main!.nodes) {
      if (node.id === 104) {
        node.options = [
          { id: 'calm', name: { text: 'Calm', safe: true } },
          { id: 'secret-boss-pact', name: { text: 'Secret Boss pact', neutral: 'A pact' } }
        ]
      }
    }
    const read = readAtlasPackage(JSON.stringify(file))
    const [shown] = read.ok ? atlasWithin(read.atlas, false) : []
    const steps = [101, 102, 103].map((point) => ({ point }))
    const chosen: AtlasPlan = {
      ...planOf(),
      tree: 'secret-boss-tree',
      parts: [{ steps: [...steps, { point: 104, option: 'secret-boss-pact' }] }]
    }
    const text = writePlanText(shown!, '', planPartsWithin(chosen, false), FRESH)
    expect(text).not.toMatch(/secret/i)
    const back = readPlanText(shown!, text)
    expect(back.ok && planSteps(back.plan)).toEqual(planSteps(chosen))
  })

  it('is refused when it repeats a point, as with two options', () => {
    const twice = [
      { point: 101 },
      { point: 102 },
      { point: 103 },
      { point: 104, option: 'more' },
      { point: 104, option: 'safer' }
    ]
    expect(readPlanText(tree, shared({ parts: [{ steps: twice }] }))).toEqual({
      ok: false,
      problem: { code: 'repeated-points', count: 1 }
    })
  })

  it('keeps each text in one short line', () => {
    const read = readPlanText(tree, shared({ ...steps(101), name: `a\n\u202eb${'x'.repeat(200)}` }))
    expect(read.ok && read.plan.name).toEqual({ text: `a b${'x'.repeat(57)}` })
  })
})

describe('what the conversation proposes', () => {
  const asked = (points: object[]): object => ({ tree: 'main', title: 'Idea', steps: points })

  it('goes after the plan as a part marked as an opinion, without what the plan has', () => {
    const now = { plan: planOf(101, 102), placed: [201], options: {} }
    const read = readSuggestedSteps(
      tree,
      asked([{ point: 102 }, { point: 103, reason: 'Good for you' }, { point: 202 }]),
      now
    )
    expect(read.ok && read.plan?.parts).toEqual([
      ...now.plan.parts,
      {
        title: { text: 'Idea' },
        opinion: true,
        steps: [{ point: 103, reason: { text: 'Good for you' } }, { point: 202 }]
      }
    ])
    expect(read.ok && planSteps(read.plan).length).toBe(4)
    expect(read.ok && read.aside).toEqual([{ step: { point: 102 }, why: 'in-route' }])
  })

  it('takes the next point of the route as following it, and changes nothing', () => {
    const plan = planOf(101, 102)
    const now = { plan, placed: [101], options: {} }
    expect(readSuggestedSteps(tree, asked([{ point: 102 }]), now)).toEqual({
      ok: true,
      plan,
      part: null,
      aside: [{ step: { point: 102 }, why: 'in-route' }]
    })
  })

  it('never drops an option in silence', () => {
    const placed = [101, 102, 103, 104]
    const more = asked([{ point: 104, option: 1 }])
    const step = { point: 104, option: 'more' }
    const chosen: Record<string, string>[] = [{}, { 104: 'safer' }]
    for (const options of chosen) {
      const read = readSuggestedSteps(tree, more, { plan: null, placed, options })
      expect(read).toMatchObject({ ok: true, part: { steps: [step] }, aside: [] })
    }
    const steps = [{ point: 104, option: 'safer' }]
    const now = { plan: { ...planOf(), parts: [{ steps }] }, placed, options: {} }
    expect(readSuggestedSteps(tree, more, now)).toMatchObject({
      part: null,
      aside: [{ step, why: 'other-option' }]
    })
  })

  it('has eight steps at most', () => {
    const now = { plan: null, placed: [], options: {} }
    const arm = [1, 2, 3, 4, 5, 6, 7, 8].map((place) => ({ point: 100 + place }))
    expect(readSuggestedSteps(tree, asked(arm), now).ok).toBe(true)
    expect(readSuggestedSteps(tree, asked([...arm, { point: 109 }]), now)).toEqual({
      ok: false,
      problem: { code: 'unreadable' }
    })
  })

  it('is refused when it is loose, unknown, repeated or past the total', () => {
    const now = { plan: planOf(101), placed: [] as number[], options: {} }
    const codeOf = (points: object[], state = now): string | null => {
      const read = readSuggestedSteps(tree, asked(points), state)
      return read.ok ? null : read.problem.code
    }
    expect(codeOf([{ point: 105 }])).toBe('not-connected')
    expect(codeOf([{ point: 7777 }])).toBe('unknown-points')
    expect(codeOf([{ point: 102 }, { point: 103 }, { point: 104, option: 'nope' }])).toBe(
      'unknown-points'
    )
    expect(codeOf([{ point: 1 }])).toBe('empty')
    const full = [2, 3, 4].flatMap((arm) => [1, 2, 3, 4, 5].map((place) => arm * 100 + place))
    expect(codeOf([{ point: 102 }], { ...now, placed: full })).toBe('too-many-points')
    expect(readSuggestedSteps(tree, 'rm -rf', now).ok).toBe(false)
    // The route's own start is gone, so a step after it hangs from nothing.
    expect(codeOf([{ point: 204 }], { ...now, plan: planOf(202, 203) })).toBe('not-connected')
  })
})
