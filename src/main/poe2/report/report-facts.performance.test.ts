import { expect, it, vi } from 'vitest'
import { collectReportFacts } from './report-facts'

const { readRecord } = vi.hoisted(() => ({ readRecord: vi.fn(async () => ({ payload: '' })) }))

vi.mock('electron', () => ({ app: { getAppMetrics: () => [] } }))
vi.mock('../../observability/index', () => ({ collectDiagnosticBundle: readRecord }))
vi.mock('../../crash-reporting/reports/crash-report-store', () => ({
  CrashReportStore: { fromUserData: () => ({ listRecent: async () => [] }) }
}))

// Electron's own, absent in Node.
Object.assign(process, { getSystemVersion: () => '15.0' })

// First check of c6c48025: each request read up to 13 MB of errors again, and ten froze the app for 4.5 s.
it('reads the record of errors once for requests in a row', async () => {
  await Promise.all([collectReportFacts(null), collectReportFacts(null)])
  await collectReportFacts(null)
  expect(readRecord).toHaveBeenCalledTimes(1)
})
