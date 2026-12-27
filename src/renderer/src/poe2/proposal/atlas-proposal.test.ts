import { beforeEach, expect, it, vi } from 'vitest'
import { madeUpAtlas } from '../../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { useAtlasData } from '../atlas/atlas-data'
import { changeAtlas, treeProgress } from '../atlas/atlas-progress'
import { openPointsAgain, pretendPointsFile } from '../atlas/pretend-points-file.test-support'
import {
  acceptAtlasSteps,
  hasNewerCard,
  noteAtlasCard,
  readAtlasCards,
  refuseAtlasSteps,
  useAtlasCards
} from './atlas-proposal'

const asked = { tree: 1, title: 'Idea', steps: [{ point: 101, reason: 'Good start' }] }
const planned = (): unknown => treeProgress('main').plan?.parts ?? null
const decision = (): string | undefined => useAtlasCards.getState().a?.decision
const arm = (which: number, places: number): number[] =>
  Array.from({ length: places }, (_, index) => which * 100 + index + 1)
const own = (...points: number[]) => ({
  tree: 'main',
  name: { text: 'Mine', safe: true as const },
  origin: 'own' as const,
  parts: [{ steps: points.map((point) => ({ point })) }]
})
const reopen = (): void => {
  useAtlasCards.setState(readAtlasCards(), true)
  openPointsAgain()
}

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key)
  })
  useAtlasData.setState({ atlas: madeUpAtlas() })
  pretendPointsFile()
  useAtlasCards.setState({}, true)
  noteAtlasCard('a', { chat: 'c', at: 1, fitted: true })
})

it('changes the route only after a yes, marked as an opinion, and takes it back', () => {
  expect(planned()).toBeNull()
  acceptAtlasSteps('a', asked)
  expect(planned()).toEqual([
    {
      title: { text: 'Idea' },
      opinion: true,
      steps: [{ point: 101, reason: { text: 'Good start' } }]
    }
  ])
  refuseAtlasSteps('a', asked)
  expect(planned()).toBeNull()
  expect(decision()).toBe('undone')
})

it('still takes it back after the app is opened again, and leaves the route that was there', () => {
  const before = own(201)
  changeAtlas('main', { plan: before })
  acceptAtlasSteps('a', asked)
  reopen()
  expect(decision()).toBe('accepted')
  refuseAtlasSteps('a', asked)
  expect(treeProgress('main').plan).toEqual(before)
  reopen()
  expect(decision()).toBe('undone')
})

it('keeps no word of the AI with the answer', () => {
  acceptAtlasSteps('a', asked)
  expect(localStorage.getItem('poe2.atlas-cards.v1')).not.toMatch(/Idea|Good start/)
})

it('goes after a route the person changed meanwhile, never over it', () => {
  changeAtlas('main', { plan: own(201) })
  acceptAtlasSteps('a', asked)
  expect(planned()).toMatchObject([{ steps: [{ point: 201 }] }, { steps: [{ point: 101 }] }])
})

it('does not take back steps the person built on', () => {
  acceptAtlasSteps('a', asked)
  const { plan } = treeProgress('main')
  const more = plan && { ...plan, parts: [...plan.parts, { steps: [{ point: 102 }] }] }
  changeAtlas('main', { plan: more })
  refuseAtlasSteps('a', asked)
  expect(treeProgress('main').plan).toEqual(more)
  expect(decision()).toBe('accepted')
})

it('checks the steps at the yes: the points placed since then can leave no room', () => {
  const steps = [{ point: 301 }, { point: 302 }, { point: 303 }, { point: 304 }]
  changeAtlas('main', { placed: [...arm(1, 6), ...arm(2, 6), 401, 402] })
  expect(acceptAtlasSteps('a', { ...asked, steps })).toBe(false)
  expect(planned()).toBeNull()
  expect(decision()).toBe('pending')
})

it('takes back the answers to its own questions too, and only those', () => {
  const steps = [
    { point: 202, gate: 'Were your maps calm?' },
    { point: 203, gate: 'Really?' }
  ]
  changeAtlas('main', { placed: [201], passed: [201] })
  acceptAtlasSteps('a', { ...asked, steps })
  changeAtlas('main', { passed: [201, 202] })
  refuseAtlasSteps('a', { ...asked, steps })
  expect(treeProgress('main')).toMatchObject({ plan: null, passed: [201], placed: [201] })
})

it('does nothing to the Atlas of another build', () => {
  const { a } = useAtlasCards.getState()
  useAtlasCards.setState({ a: { ...a!, atlas: 'another' } })
  acceptAtlasSteps('a', asked)
  refuseAtlasSteps('a', asked)
  expect(planned()).toBeNull()
  expect(decision()).toBe('pending')
})

it('has nothing to accept when the steps only follow the route, or are not possible', () => {
  const plan = own(101, 102)
  changeAtlas('main', { plan })
  for (const written of [asked, { ...asked, steps: [{ point: 105 }] }, { ...asked, tree: 9 }, {}]) {
    expect(acceptAtlasSteps('a', written)).toBe(false)
  }
  expect(treeProgress('main').plan).toBe(plan)
  expect(decision()).toBe('pending')
})

it('knows a newer card of the same conversation, also when it is not on the screen', () => {
  noteAtlasCard('b', { chat: 'c', at: 5, fitted: true })
  noteAtlasCard('other', { chat: 'd', at: 9, fitted: true })
  reopen()
  const cards = useAtlasCards.getState()
  expect(hasNewerCard(cards, { chat: 'c', at: 1 })).toBe(true)
  expect(hasNewerCard(cards, { chat: 'c', at: 5 })).toBe(false)
})

it('asks again, and puts nothing twice, when only the route reached the disk', () => {
  const pending = useAtlasCards.getState()
  acceptAtlasSteps('a', asked)
  // The points have a file of their own; the answer to the card was still in the window's storage.
  openPointsAgain()
  useAtlasCards.setState(pending, true)
  acceptAtlasSteps('a', asked)
  expect(planned()).toMatchObject([{ opinion: true, steps: [{ point: 101 }] }])
})
