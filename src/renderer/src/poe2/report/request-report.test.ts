// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useSettingsPlace } from '../settings/settings-place'
import { useShellPlace } from '../shell/shell-place'
import { requestReport } from './request-report'

const draft = {
  kind: 'broken' as const,
  happened: 'a',
  photos: [],
  facts: true,
  item: null,
  build: false,
  conversation: false,
  problem: 'the last error'
}

it('sends the errors of the window as they were', async () => {
  const preview = vi.fn(async (_request: { errors: string[]; screen: string }) => ({
    ok: false,
    reason: 'refused'
  }))
  vi.stubGlobal('api', { poe2Report: { preview } })
  window.poe2StartReport = { errors: ['the first error', 'the second error'] }
  await requestReport(draft, null, null)
  expect(preview.mock.calls[0]![0].errors).toEqual([
    'the first error',
    'the second error',
    'the last error'
  ])
})

it('says by itself the screen the window was opened from', async () => {
  const preview = vi.fn(async (_request: { screen: string }) => ({ ok: false, reason: 'refused' }))
  vi.stubGlobal('api', { poe2Report: { preview } })
  usePoe2Preferences.setState({ setupDone: true })
  useShellPlace.setState({ view: 'tabs', tab: 'tree' })
  await requestReport(draft, null, null)
  useSettingsPlace.setState({ open: true })
  await requestReport(draft, null, null)
  expect(preview.mock.calls.map(([request]) => request.screen)).toEqual(['tree', 'settings'])
})
