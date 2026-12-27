// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { keptBuild } from '../build/kept-build.test-support'

const keepMarked = vi.fn(async (_owner: string, _points: readonly number[] | null) => {})
const open = async () => {
  vi.resetModules()
  return { ...(await import('./live-character')), ...(await import('../build/kept-builds')) }
}
const [one, other] = [keptBuild('one'), keptBuild('other')]

beforeEach(() => {
  localStorage.clear()
  keepMarked.mockClear()
  Object.assign(window, { api: { poe2Build: { keepMarked } } })
})

it('keeps what was marked for each build, also of two of the same class', async () => {
  const { markByHand, undoByHand, useLive, tellKept } = await open()
  markByHand('one', { taken: [11, 12] })
  markByHand('one', { taken: [11, 12, 13] })
  markByHand('other', { taken: [21] })
  markByHand('one', { taken: [11] })
  undoByHand('one')
  expect(keepMarked.mock.calls.findLast(([owner]) => owner === 'one')).toEqual([
    'one',
    [11, 12, 13]
  ])
  expect(useLive.getState().byHand).toMatchObject({
    one: { taken: [11, 12, 13] },
    other: { taken: [21] }
  })
  // What the list had before does not come back over what was just marked, nor after it was let go.
  tellKept([{ ...one, marked: [11] }, other])
  expect(useLive.getState().byHand.one?.taken).toEqual([11, 12, 13])
  markByHand('one', { taken: null })
  tellKept([{ ...one, marked: [11] }, other])
  expect(useLive.getState().byHand.one?.taken).toBeNull()

  const next = await open()
  next.tellKept([{ ...one, marked: [11, 12] }, other])
  expect(next.useLive.getState().byHand).toEqual({
    one: { level: null, taken: [11, 12], past: [] }
  })
})

it('gives the progress an earlier version kept by class to one build alone, once', async () => {
  localStorage.setItem(
    'poe2.playing.v1',
    '{"witch lich":{"level":14,"taken":[11]},"monk":{"level":9,"taken":null}}'
  )
  const { tellKept, useLive } = await open()
  tellKept([])
  expect(keepMarked).not.toHaveBeenCalled()
  tellKept([one, other])
  expect(keepMarked.mock.calls).toEqual([['one', [11]]])
  expect(Object.keys(useLive.getState().byHand)).toEqual(['one'])
  await vi.waitFor(() => expect(localStorage.getItem('poe2.playing.v1')).toBeNull())
})

it('keeps the progress of an earlier version until the list has it on the disk', async () => {
  const old = '{"witch lich":{"level":14,"taken":[11]}}'
  localStorage.setItem('poe2.playing.v1', old)
  vi.spyOn(console, 'error').mockImplementationOnce(() => {})
  keepMarked.mockRejectedValueOnce(new Error('the disk is full'))
  const { tellKept, markByHand } = await open()
  tellKept([one])
  await vi.waitFor(() => expect(console.error).toHaveBeenCalled())
  markByHand('one', { taken: [11, 12] })
  tellKept([one])
  expect(localStorage.getItem('poe2.playing.v1')).toBe(old)
  expect(keepMarked.mock.lastCall).toEqual(['one', [11, 12]])

  const next = await open()
  next.tellKept([one])
  expect(next.useLive.getState().byHand.one?.taken).toEqual([11])
  await vi.waitFor(() => expect(localStorage.getItem('poe2.playing.v1')).toBeNull())
})

it('lets go of what was saved wrong', async () => {
  localStorage.setItem('poe2.playing.v1', '{"witch lich":{"level":9000,"taken":["x"]}}')
  const { tellKept, useLive } = await open()
  tellKept([one])
  expect(useLive.getState().byHand).toEqual({})
})

it('believes the game first, and the person where the game does not know', async () => {
  const { liveCharacter } = await open()
  const game = { level: 40, taken: null, source: 'game-log', at: '2026-01-01T00:00:00Z' } as const
  expect(liveCharacter({ game, byHand: { level: 14, taken: [11], past: [] } }, 30)).toEqual({
    level: 40,
    taken: [11],
    source: 'game-log',
    at: '2026-01-01T00:00:00Z'
  })
})

it('follows the character of the game even when its first points come from the build', async () => {
  const { liveCharacter } = await open()
  const game = { level: 42, taken: [11], source: 'build-file', at: null } as const
  expect(liveCharacter({ game, byHand: undefined }, 80)).toMatchObject({
    level: 42,
    source: 'game-log'
  })
})
