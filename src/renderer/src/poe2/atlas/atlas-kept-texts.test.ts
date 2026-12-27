import { beforeEach, expect, it } from 'vitest'
import { planPartsWithin, type AtlasPlan } from '../../../../shared/poe2/atlas'
import { readAtlasPackage } from '../../../../shared/poe2/atlas/atlas-package'
import {
  madeUpAtlas,
  madeUpAtlasFile
} from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAtlasData } from './atlas-data'
import { changeAtlas, treeProgress } from './atlas-progress'
import { openPointsAgain, pointsFile, pretendPointsFile } from './pretend-points-file.test-support'

const atlas = madeUpAtlas()
const { tree, name, parts } = atlas.routes[0]!
const ready: AtlasPlan = { tree, name, parts, origin: 'package' }
const onDisk = (): string => pointsFile.text ?? ''
/** As when the app opens: the kept route is read before the file is. */
function openAgain(file = atlas): void {
  useAtlasData.setState({ atlas: null })
  openPointsAgain()
  useAtlasData.setState({ atlas: file })
}

beforeEach(() => {
  usePoe2Preferences.setState({ spoilers: false })
  pretendPointsFile()
  useAtlasData.setState({ atlas })
})

it('keeps no hidden text with spoilers off, and the file says it again', () => {
  changeAtlas('main', { plan: ready })
  changeAtlas('main', { plan: null })
  changeAtlas('main', { plan: ready })
  expect(onDisk()).toContain('Were your last three maps calm?')
  expect(onDisk()).not.toMatch(/secret/i)
  openAgain()
  expect(treeProgress('main').plan).toEqual(ready)
  expect(onDisk()).not.toMatch(/secret/i)
})

it('takes the hidden texts out as soon as spoilers are turned off', () => {
  usePoe2Preferences.setState({ spoilers: true })
  changeAtlas('main', { plan: ready })
  expect(onDisk()).toContain('Secret')
  usePoe2Preferences.setState({ spoilers: false })
  expect(onDisk()).not.toMatch(/secret/i)
  usePoe2Preferences.setState({ spoilers: true })
  expect(onDisk()).toContain('Secret')
})

it('cleans what an older version kept, once the file is read', () => {
  const trees = { main: { placed: [101], options: {}, passed: [], plan: ready, past: [] } }
  pointsFile.text = JSON.stringify({ atlases: { a: { label: 'A', trees } }, of: {} })
  openAgain()
  expect(onDisk()).not.toMatch(/secret/i)
  expect(onDisk()).toContain('"placed":[101]')
})

it('still says something is hidden, and stops at its question, when the file changed', () => {
  changeAtlas('main', { plan: ready })
  openAgain({ ...atlas, routes: [], segments: [] })
  const { plan } = treeProgress('main')
  expect(plan?.parts[1]?.steps[2]?.gate).toMatchObject({ text: '' })
  expect(planPartsWithin(plan, false)[1]?.steps[2]?.gate).toBe('')
  // The number is still there for when the file has it again.
  changeAtlas('main', { placed: [101] })
  openAgain()
  expect(treeProgress('main').plan).toEqual(ready)
})

/** The same file after its author wrote some texts again. */
function corrected(...changes: readonly (readonly [string, string])[]): typeof atlas {
  let text = JSON.stringify(madeUpAtlasFile())
  for (const [before, after] of changes) {
    expect(text).toContain(before)
    text = text.replaceAll(before, after)
  }
  const read = readAtlasPackage(text)
  if (!read.ok) {
    throw new Error(read.problem)
  }
  return read.atlas
}
const shown = (spoilers: boolean): string => {
  const { plan } = treeProgress('main')
  return JSON.stringify([plan?.name, planPartsWithin(plan, spoilers)])
}

it('finds a corrected text by its place in the route, and keeps its neutral words', () => {
  changeAtlas('main', { placed: [101] })
  changeAtlas('main', { plan: ready })
  expect(onDisk()).toContain('Reach the next area')
  expect(onDisk()).not.toMatch(/secret/i)
  const file = corrected(
    ['Secret Boss farm', 'Secret Boss, farm'],
    ['Finds Secret Place early', 'Finds Secret Place, early'],
    ['Reach Secret Place', 'Reach Secret Place, then rest'],
    ['Is Secret Boss gone?', 'Is Secret Boss gone, or not?']
  )
  openAgain(file)
  const [route] = file.routes
  expect(treeProgress('main').plan).toMatchObject({ name: route!.name, parts: route!.parts })
  expect(onDisk()).not.toMatch(/secret/i)
  // Once more, now from the new texts.
  openAgain(file)
  expect(treeProgress('main').plan?.parts).toEqual(route!.parts)
})

it('finds it also after the person took points out and the author moved one', () => {
  const [first, second] = parts
  const steps = first!.steps.filter(({ point }) => point > 102)
  changeAtlas('main', { plan: { ...ready, parts: [{ ...first!, steps }, second!] } })
  openAgain(corrected(['Finds Secret Place early', 'Finds it, early']))
  const { plan } = treeProgress('main')
  expect(plan?.parts[0]?.steps[0]?.reason?.text).toBe('Finds it, early')
  expect(plan?.parts[1]?.title?.text).toBe('Secret Place')
})

it('finds the texts of a route made for the build in their own stretch', () => {
  const stretch = atlas.segments.find(({ id }) => id === 'hard-fights')!
  const { title, goal, warning, steps } = stretch
  const way = [401, 402, 403, 404].map((point) => ({ point, onTheWay: true as const }))
  const part = { title, goal, warning, steps: [...way, ...steps] }
  changeAtlas('main', { plan: { ...ready, origin: 'build', parts: [part] } })
  const file = corrected(
    ['Secret Boss hunt', 'Secret Boss, hunt'],
    ['Secret Boss drops more', 'Secret Boss drops, more']
  )
  openAgain(file)
  const [made] = treeProgress('main').plan!.parts
  expect(made?.title).toEqual({ text: 'Secret Boss, hunt', neutral: 'Hard fights' })
  expect(made?.steps.at(-1)?.reason?.text).toBe('Secret Boss drops, more')
})

it('shows the neutral words when the file has the text nowhere', () => {
  changeAtlas('main', { plan: ready })
  openAgain({ ...atlas, routes: [], segments: [] })
  for (const spoilers of [false, true]) {
    expect(planPartsWithin(treeProgress('main').plan, spoilers)[1]?.goal).toBe(
      'Reach the next area'
    )
  }
})

it('never says the words of the file as if they were the AI\u2019s or somebody else\u2019s', () => {
  const steps = [{ point: 103, reason: { text: 'Secret words of another' } }]
  for (const plan of [
    { ...ready, origin: 'imported' as const, parts: [{ steps }] },
    { ...ready, parts: [parts[0]!, { opinion: true as const, steps }] }
  ]) {
    changeAtlas('main', { plan })
    openAgain()
    expect(treeProgress('main').plan?.parts.at(-1)?.steps[0]?.reason?.text).toBe('')
  }
})

it('hides a kept text that the file no longer calls safe', () => {
  changeAtlas('main', { plan: ready })
  const was = '{"text":"Keeps maps calm","safe":true}'
  openAgain(corrected([was, '{"text":"Keeps maps calm","neutral":"Calmer"}']))
  expect(shown(false)).not.toContain('Keeps maps calm')
  expect(shown(false)).toContain('Calmer')
  expect(onDisk()).not.toContain('Keeps maps calm')
  changeAtlas('main', { plan: ready })
  openAgain(corrected([was, '"Keeps the maps calm"']))
  expect(shown(false)).not.toContain('maps calm"')
  expect(onDisk()).not.toMatch(/Keeps (?:the )?maps calm/)
})
