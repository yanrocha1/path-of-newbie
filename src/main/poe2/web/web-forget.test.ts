import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const did: string[] = []
let open: object[] = []
let cookies: object[] = []
const step = (name: string) => async (): Promise<void> => void did.push(name)
const web = {
  clearData: async (): Promise<void> => {
    did.push('data')
    cookies = []
  },
  clearAuthCache: step('passwords'),
  cookies: { flushStore: step('disk'), get: async () => cookies }
}
const forgetCopyAnswers = vi.fn()
const dropRunningRequests = vi.fn(() => void did.push('requests'))
vi.mock('electron', () => ({ webContents: { getAllWebContents: () => open } }))
vi.mock('./web-session', () => ({
  prepareWebSession: () => web,
  forgetCopyAnswers,
  dropRunningRequests
}))
vi.mock('./web-tabs', () => ({ isWebTab: (page: { web?: boolean }) => page.web === true }))

const { forgetSites } = await import('./web-forget')

beforeEach(() => {
  vi.useFakeTimers()
  did.length = 0
  cookies = [{}]
  open = [{}]
})
afterEach(() => vi.useRealTimers())

it('erases what the sites kept once the last page is closed', async () => {
  open = [{}, { web: true }]
  const done = forgetSites()
  await vi.advanceTimersByTimeAsync(500)
  expect(did).toEqual([])
  open = [{}]
  await vi.advanceTimersByTimeAsync(500)
  expect(await done).toBe(true)
  expect(did).toEqual(['requests', 'data', 'passwords', 'disk'])
  expect(forgetCopyAnswers).toHaveBeenCalled()
})

it('looks again before saying it is done, and erases what came late', async () => {
  const done = forgetSites()
  await vi.advanceTimersByTimeAsync(100)
  cookies = [{ late: true }]
  await vi.advanceTimersByTimeAsync(1000)
  expect(await done).toBe(true)
  expect(cookies).toEqual([])
  expect(did.filter((what) => what === 'data')).toHaveLength(2)
})

it('erases nothing under an open page, and says so', async () => {
  open = [{ web: true }]
  const done = forgetSites()
  await vi.advanceTimersByTimeAsync(5000)
  expect(await done).toBe(false)
  expect(did).toEqual([])
})

it('says when a login stayed or the erasing failed', async () => {
  const { clearData } = web
  web.clearData = step('data')
  const done = forgetSites()
  await vi.advanceTimersByTimeAsync(1000)
  expect(await done).toBe(false)
  web.clearData = async () => {
    throw new Error('disk')
  }
  expect(await forgetSites()).toBe(false)
  web.clearData = clearData
})
