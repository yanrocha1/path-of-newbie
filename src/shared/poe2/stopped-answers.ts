import { agentTurnVerdict } from '../agent-status/lifecycle/agent-turn-outcome'
import type { AgentJournalRenderItem } from '../agent-session/journal/agent-session-journal-types'
import {
  readAgentJournalTurn,
  readAgentJournalTurnOutcome
} from '../agent-session/lifecycle/records/agent-session-turn-record'

type Row = Pick<AgentJournalRenderItem, 'itemId' | 'body' | 'turnScope'>

/** The last words of each turn that did not get to its end: stopped, failed or cut by the app. */
export function stoppedAnswers(items: readonly Row[]): ReadonlySet<string> {
  const stopped = new Set<string>()
  const lastWords = new Map<string, string>()
  for (const { itemId, body, turnScope } of items) {
    const turn = readAgentJournalTurn(body)
    if (turn) {
      const verdict = agentTurnVerdict({
        state: turn.state,
        outcome: readAgentJournalTurnOutcome(turn)
      })
      if (verdict !== null && verdict !== 'success') {
        stopped.add(itemId)
      }
    } else if (body.kind === 'message' && body.role === 'assistant' && turnScope?.kind === 'turn') {
      lastWords.set(turnScope.turnItemId, itemId)
    }
  }
  return new Set([...lastWords].flatMap(([turn, answer]) => (stopped.has(turn) ? [answer] : [])))
}
