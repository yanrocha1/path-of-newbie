import { create } from 'zustand'
import type { Poe2MyReport } from '../../../../shared/poe2/report'

/** The reports sent from this PC, as main keeps them, and whether the app closed by itself before. */
export const useMyReports = create<{ reports: readonly Poe2MyReport[]; hasCrashed: boolean }>(
  () => ({ reports: [], hasCrashed: false })
)

const failed = (error: unknown): void =>
  console.error('[poe2] the reports of this PC did not answer', error)

export function watchMyReports(): () => void {
  const { poe2Report } = window.api
  const stop = poe2Report.onChanged((reports) => useMyReports.setState({ reports }))
  void poe2Report.mine().then((reports) => useMyReports.setState({ reports }), failed)
  void poe2Report
    .closed()
    .then((closed) => useMyReports.setState({ hasCrashed: closed !== null }), failed)
  return stop
}

/** Offered once for each time it happened. */
export function crashTold(): void {
  useMyReports.setState({ hasCrashed: false })
  void window.api.poe2Report.closedTold().catch(failed)
}
