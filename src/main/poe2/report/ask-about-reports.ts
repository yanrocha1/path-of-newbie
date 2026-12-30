import { asState, STATUS_TYPE } from '../../../shared/poe2/report/report-status'
import type { KeptReport } from './my-reports'
import { postToService } from './report-send'

/** Asks the service what became of these, and writes it on them. False when no answer of ours came. */
export async function askAbout(
  open: readonly KeptReport[],
  address: string,
  patienceMs?: number
): Promise<boolean> {
  const asks = open.map(({ number: id, secret }) => ({ id, secret }))
  const question = new TextEncoder().encode(JSON.stringify({ v: 1, asks }))
  const { outcome, body } = await postToService(address, STATUS_TYPE, question, patienceMs)
  const answers = outcome === 'sent' && Array.isArray(body.reports) ? body.reports : []
  if (answers.length !== open.length) {
    return false
  }
  open.forEach((kept, index) => {
    const state = asState(answers[index])
    if (answers[index] === null) {
      kept.isClosed = true
    } else if (state) {
      // Only seen says nothing the person could read, so it calls nobody.
      const isNews = state.fixed !== kept.state.fixed || state.answer !== kept.state.answer
      kept.isNew ||= isNews && (state.fixed !== null || state.answer !== null)
      kept.state = state
    }
  })
  return true
}
