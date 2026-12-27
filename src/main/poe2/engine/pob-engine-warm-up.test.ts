import os from 'node:os'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EngineWarmUp } from './pob-engine-warm-up'

const { PRIORITY_BELOW_NORMAL: LOW, PRIORITY_NORMAL: NORMAL } = os.constants.priority
const READY = { xml: '<build/>', fp: 'one', phase: {}, arrival: 1 }
let engine: { running: boolean; pid: number | null }
let mayRun: boolean
let loaded: (error?: Error) => void
const readyBuild = vi.fn(async (): Promise<typeof READY | { reason: 'no-build' }> => READY)
const read = vi.fn((): Promise<null> => {
  engine.running = true
  return new Promise((resolve, reject) => {
    loaded = (error) => (error ? reject(error) : resolve(null))
  })
})
let priorities: (readonly [number, number])[]
let warming: EngineWarmUp

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  engine = { running: false, pid: null }
  mayRun = true
  priorities = []
  vi.spyOn(os, 'setPriority').mockImplementation((pid: number, to?: number) => {
    priorities.push([pid, to!])
  })
  warming = new EngineWarmUp(
    { inTurn: (task) => task(), canRunWorker: async () => mayRun, readyBuild, read },
    () => engine
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('opens it giving way to the game, and only until it is ready', async () => {
  const done = warming.run()
  await vi.advanceTimersByTimeAsync(120)
  // Electron does not know the number of the process at once.
  expect(priorities).toEqual([])
  engine.pid = 12
  await vi.advanceTimersByTimeAsync(500)
  expect(priorities).toEqual([[12, LOW]])
  loaded()
  expect(await done).toBe('open')
  expect(priorities).toEqual([
    [12, LOW],
    [12, NORMAL]
  ])
})

it('stops giving way as soon as somebody waits for it', async () => {
  const done = warming.run()
  engine.pid = 12
  await vi.advanceTimersByTimeAsync(60)
  warming.hurry()
  warming.hurry()
  expect(priorities.at(-1)).toEqual([12, NORMAL])
  loaded()
  await done
  expect(priorities).toHaveLength(2)
})

it('never slows it once somebody waited before its number was known', async () => {
  const done = warming.run()
  await vi.advanceTimersByTimeAsync(10)
  warming.hurry()
  engine.pid = 12
  await vi.advanceTimersByTimeAsync(500)
  loaded()
  await done
  expect(priorities).toEqual([])
})

it('leaves an open engine alone', async () => {
  engine = { running: true, pid: 12 }
  expect(await warming.run()).toBe('open')
  expect(read).not.toHaveBeenCalled()
})

it('opens nothing without memory or without a build', async () => {
  mayRun = false
  expect(await warming.run()).toBe('not-now')
  mayRun = true
  readyBuild.mockResolvedValueOnce({ reason: 'no-build' })
  expect(await warming.run()).toBe('not-now')
  expect(read).not.toHaveBeenCalled()
})

it('says so when it fails, and may be asked again', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const done = warming.run()
  await vi.advanceTimersByTimeAsync(0)
  loaded(new Error('fell'))
  expect(await done).toBe('failed')
  expect(quiet).toHaveBeenCalledOnce()
  engine.running = false
  const again = warming.run()
  await vi.advanceTimersByTimeAsync(0)
  loaded()
  expect(await again).toBe('open')
})

it('fails quietly when the build cannot be read', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  readyBuild.mockRejectedValueOnce(new Error('disk'))
  expect(await warming.run()).toBe('failed')
})

it('never slows it for somebody who asked before it began to open', async () => {
  const done = warming.run()
  warming.hurry()
  engine.pid = 12
  await vi.advanceTimersByTimeAsync(500)
  expect(warming.isUnasked).toBe(false)
  loaded()
  await done
  expect(priorities).toEqual([])
})

it('may be tried later when it was stopped for want of memory', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const done = warming.run()
  expect(warming.isUnasked).toBe(false)
  await vi.advanceTimersByTimeAsync(0)
  expect(warming.isUnasked).toBe(true)
  mayRun = false
  loaded(new Error('stopped'))
  expect(await done).toBe('not-now')
  expect(warming.isUnasked).toBe(false)
})
