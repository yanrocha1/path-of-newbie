import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  atlasWithin,
  planPartsWithin,
  planSteps,
  stepsLeft,
  type AtlasPlan
} from '../../../../shared/poe2/atlas'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import {
  askedOnWay,
  changeAtlas,
  editedPlan,
  placePath,
  treeProgress,
  undoAtlas
} from './atlas-progress'
import { useAtlasData } from './atlas-data'
import { savedTrees } from './atlas-saved'
import { useAtlasStore } from './atlas-store'
import { openPointsAgain, pointsFile, pretendPointsFile } from './pretend-points-file.test-support'

const atlas = madeUpAtlas()
const [route] = atlas.routes
const [main] = atlas.trees
const { tree, name, parts } = route!
const ready: AtlasPlan = { tree, name, parts, origin: 'package' }
const now = (tree: string): object => {
  const { past, ...rest } = treeProgress(tree)
  return { ...rest, undoable: past.length }
}

beforeEach(() => {
  pretendPointsFile()
  useAtlasData.setState({ atlas })
})

describe('the Atlas progress', () => {
  it('undoes each tree by itself, also after the app was closed', () => {
    changeAtlas('main', { plan: ready })
    placePath(main!, [101, 102, 103, 104], [{ point: 104, option: 'safer' }])
    changeAtlas('test-ritual', { placed: [2] })
    changeAtlas('main', { passed: [104] })
    changeAtlas('main', { placed: [], options: {}, passed: [], plan: null })
    openPointsAgain()

    undoAtlas('main')
    const placed = [101, 102, 103, 104]
    const options = { 104: 'safer' }
    expect(now('main')).toEqual({ placed, options, passed: [104], plan: ready, undoable: 3 })
    undoAtlas('main')
    expect(now('main')).toEqual({ placed, options, passed: [], plan: ready, undoable: 2 })
    undoAtlas('main')
    expect(now('main')).toEqual({
      placed: [],
      options: {},
      passed: [],
      plan: ready,
      undoable: 1
    })
    undoAtlas('main')
    undoAtlas('main')
    expect(now('main')).toEqual({ placed: [], options: {}, passed: [], plan: null, undoable: 0 })
    expect(now('test-ritual')).toMatchObject({ placed: [2], undoable: 1 })
  })

  it('keeps the change on the screen, says that the PC refused it, and tries again', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    pointsFile.isFull = true
    changeAtlas('main', { placed: [5] })
    await vi.advanceTimersByTimeAsync(0)
    expect(treeProgress('main').placed).toEqual([5])
    expect(useAtlasStore.getState().saved).toBe(false)
    expect(pointsFile.text).toBeNull()
    pointsFile.isFull = false
    await vi.advanceTimersByTimeAsync(6000)
    expect(useAtlasStore.getState().saved).toBe(true)
    expect(pointsFile.text).toContain('"placed":[5]')
    vi.useRealTimers()
  })

  it('reads damaged data as nothing, and an unknown origin as somebody else’s plan', () => {
    expect(savedTrees(7)).toEqual({})
    const nothing = { placed: [], options: {}, passed: [], plan: null, past: [] }
    const damaged = { main: { placed: ['5'], options: 3, plan: { tree: 'main' }, past: 3 } }
    expect(savedTrees(damaged)).toEqual({ main: nothing })
    const odd = savedTrees({
      main: {
        plan: {
          tree: 'main',
          name: { text: 'X', safe: 'yes' },
          origin: '?',
          parts: [{ steps: [{ point: 5 }] }]
        }
      }
    })
    expect(odd.main?.plan).toEqual({
      tree: 'main',
      name: { text: 'X' },
      origin: 'imported',
      parts: [{ steps: [{ point: 5 }] }]
    })
    expect(treeProgress('constructor').placed).toEqual([])
  })
})

describe('a way through several points of the route', () => {
  const path = [101, 102, 103, 104, 105]
  const steps = planPartsWithin(ready, false).flatMap((part) => part.steps)
  const [shown] = atlasWithin(madeUpAtlas(), false)

  it('stops at a question on the way until it is answered', () => {
    expect(askedOnWay(path, steps, [])).toMatchObject({
      point: 104,
      gate: 'Were your last three maps calm?'
    })
    expect(askedOnWay(path, steps, [104])).toBeUndefined()
    expect(askedOnWay([101, 102], steps, [])).toBeUndefined()
    // A hidden question is still one.
    expect(askedOnWay([201, 202], steps, [])).toMatchObject({ point: 202, gate: '' })
  })

  it('marks no option the person did not see, and the route then asks for it', () => {
    placePath(main!, path, steps)
    const { placed, options } = treeProgress('main')
    expect(placed).toEqual(path)
    expect(options).toEqual({})
    expect(stepsLeft(shown!, planSteps(ready), { placed, options })[0]).toBe(104)
  })

  it('never marks an option the file no longer has', () => {
    placePath(main!, [101, 102, 103, 104], [{ point: 104, option: 'gone' }])
    expect(treeProgress('main')).toMatchObject({ placed: [101, 102, 103, 104], options: {} })
  })
})

it('keeps the reasons and the hidden name of a plan the person changed on the map', () => {
  const steps = [101, 102, 103, 201, 202, 203]
  const changed = editedPlan('main', ready, { name: null, steps }, false)
  expect(changed.origin).toBe('package')
  expect(changed.name).toEqual(route!.name)
  expect(changed.parts.map((part) => part.steps.map(({ point }) => point))).toEqual([
    [101, 102, 103],
    [201, 202],
    [203]
  ])
  expect(changed.parts[0]?.steps[0]).toEqual(route!.parts[0]!.steps[0])
  const renamed = editedPlan(
    'main',
    changed,
    { name: { text: 'Mine', safe: true }, steps: [...steps, 204] },
    false
  )
  expect(renamed).toMatchObject({ name: { text: 'Mine', safe: true }, origin: 'own' })
  expect(renamed.parts.at(-1)).toEqual({ steps: [{ point: 203 }, { point: 204 }] })
})

it('never keeps a hidden name as a safe one when the spoilers change during the edit', () => {
  const steps = [101, 102]
  // Not touched, whatever the spoilers are at the end.
  for (const spoilers of [true, false]) {
    expect(editedPlan('main', ready, { name: null, steps }, spoilers)).toMatchObject({
      name: route!.name,
      origin: 'package'
    })
  }
  for (const text of ['Secret Boss farm', 'Secret Boss farm 2']) {
    const { name } = editedPlan('main', ready, { name: { text }, steps }, false)
    expect(name).toEqual({ text })
  }
})
