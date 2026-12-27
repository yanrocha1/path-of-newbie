// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { useSettingsPlace } from '../settings/settings-place'
import { useShellPlace } from '../shell/shell-place'
import { backToNotice } from './back-to-notice'
import { forgetNotices, noteNotice, noticesSaid, useLastNotices } from './last-notices'

const titles = (): string[] => useLastNotices.getState().notices.map(({ title }) => title)

beforeEach(() => {
  noticesSaid([])
  forgetNotices()
})

it('keeps what was said once, the newest first, while it only changes sides', () => {
  const live = { kind: 'live', title: 'Stopped' } as const
  const pieces = { kind: 'pieces', title: 'Whose' } as const
  noticesSaid([live, pieces])
  noticesSaid([live, pieces])
  expect(titles()).toEqual(['Stopped', 'Whose'])
  noticesSaid([pieces])
  expect(titles()).toEqual(['Stopped', 'Whose'])
  // Over, and then again: it is news, and has one line only.
  noticesSaid([])
  noticesSaid([pieces])
  expect(titles()).toEqual(['Whose', 'Stopped'])
})

it('is there after the app opens again, short, and without what does not read', async () => {
  for (let n = 1; n <= 15; n += 1) {
    noteNotice({ kind: 'level', title: `Level ${n}` }, n)
  }
  const [key] = Object.keys({ ...localStorage })
  const kept = JSON.parse(localStorage.getItem(key!)!)
  localStorage.setItem(key!, JSON.stringify([{ kind: 'other', title: 'x', at: 1 }, 3, ...kept]))
  vi.resetModules()
  const again = await import('./last-notices')
  const { notices } = again.useLastNotices.getState()
  expect(notices[0]).toEqual({ kind: 'level', title: 'Level 15', at: 15 })
  expect(notices.length).toBeLessThanOrEqual(12)
  again.forgetNotices()
  expect(localStorage.getItem(key!)).toBeNull()
})

it('goes back to the notice while it waits, and to its subject afterwards', () => {
  useSettingsPlace.setState({ open: true, page: 'notices', menu: false })
  noticesSaid([{ kind: 'filter', title: 'Changed' }])
  backToNotice('filter')
  expect(useSettingsPlace.getState().open).toBe(false)
  expect(useLastNotices.getState().asked).toBe('filter')
  noticesSaid([])
  backToNotice('filter')
  expect(useSettingsPlace.getState()).toMatchObject({ open: true, page: 'filter' })
  backToNotice('vendors')
  expect(useSettingsPlace.getState().open).toBe(false)
  expect(useShellPlace.getState().tab).toBe('build')
})
