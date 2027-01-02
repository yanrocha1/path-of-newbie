import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPanelKeyNews } from './panel-key-news'

const GAME = 77
const SCREEN = { x: 0, y: 0, width: 1920, height: 1080 }
let front: number
let hidesOthers: boolean
let isUntold: boolean
let opened: { shown: boolean; gone: boolean; ready: () => void }[]
let news: ReturnType<typeof createPanelKeyNews>

beforeEach(() => {
  vi.useFakeTimers()
  front = GAME
  hidesOthers = false
  isUntold = true
  opened = []
  news = createPanelKeyNews({
    isUntold: () => isUntold,
    told: () => void (isUntold = false),
    open: () => {
      const one = { shown: false, gone: false, ready: () => {} }
      opened.push(one)
      return {
        once: (_name: string, act: () => void) => void (one.ready = act),
        on: () => {},
        webContents: { on: () => {} },
        isDestroyed: () => one.gone,
        destroy: () => void (one.gone = true),
        showInactive: () => void (one.shown = true)
      } as never
    },
    game: {
      find: async () => ({ window: GAME, place: SCREEN, hidesOthers }),
      isFront: (window) => window === front
    },
    areaOf: () => SCREEN,
    tell: () => {},
    mayShow: () => true
  })
})
afterEach(() => {
  news.close()
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})
const enter = async (): Promise<void> => {
  front = GAME
  news.keyWorks()
  await vi.advanceTimersByTimeAsync(0)
  opened.at(-1)?.ready()
}

it('is said once over the game, and leaves by itself', async () => {
  await enter()
  news.keyWorks()
  await vi.advanceTimersByTimeAsync(5000)
  expect(opened).toEqual([expect.objectContaining({ shown: true, gone: false })])
  expect(isUntold).toBe(false)
  await vi.advanceTimersByTimeAsync(8000)
  expect(opened[0]!.gone).toBe(true)
  await enter()
  expect(opened).toHaveLength(1)
})

it('comes again when there was no time to read it, or the game hid it', async () => {
  hidesOthers = true
  await enter()
  expect([opened.length, isUntold]).toEqual([0, true])
  hidesOthers = false
  await enter()
  await vi.advanceTimersByTimeAsync(1000)
  front = 5
  await vi.advanceTimersByTimeAsync(1000)
  expect([opened[0]!.gone, isUntold]).toEqual([true, true])
  await enter()
  expect(opened).toHaveLength(2)
})

it('is not said to who already opened the panel', async () => {
  news.known()
  await enter()
  expect(opened).toHaveLength(0)
})
