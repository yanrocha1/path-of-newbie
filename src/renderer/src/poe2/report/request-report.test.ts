// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { requestReport } from './request-report'

it('sends the errors of the window as they were', async () => {
  const preview = vi.fn(async (_request: { errors: string[] }) => ({
    ok: false,
    reason: 'refused'
  }))
  vi.stubGlobal('api', { poe2Report: { preview } })
  window.poe2StartReport = { errors: ['the first error', 'the second error'] }
  const draft = {
    kind: 'broken' as const,
    screen: null,
    happened: 'a',
    photos: [],
    facts: true,
    item: null,
    build: false,
    conversation: false,
    problem: 'the last error'
  }
  await requestReport(draft, null, null)
  expect(preview.mock.calls[0]![0].errors).toEqual([
    'the first error',
    'the second error',
    'the last error'
  ])
})
