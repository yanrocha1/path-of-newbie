import { unwrapCodexPowerShell } from '../../bots/bot-look-around-shell-syntax'
import { decideForChat } from '../access/ai-access'
import type { CodexChanges } from '../access/codex-changes'
import { codexRequest } from '../access/requests'

// poe2: apart from `codex.ts` for the same reason as `codex-thread-start.ts`.

/** The app's answer to what Codex asks before acting; null when it is the person's to give. */
export function answerCodexAsk(
  sessionId: string,
  request: { method: string; params: unknown },
  changes: CodexChanges
): { decision: 'accept' | 'decline'; why?: string } | null {
  const { all, erased } = changes.of(request.params)
  const asked = codexRequest(request.method, request.params, all, erased)
  const answer = asked && decideForChat(sessionId, asked)
  return !answer || answer.does === 'ask'
    ? null
    : answer.does === 'allow'
      ? { decision: 'accept' }
      : { decision: 'decline', why: answer.why }
}

/** Codex takes no reason with a "no", and would give the whole request up. */
export const codexRefusalTold = (why: string): Record<string, unknown> => ({
  type: 'message',
  role: 'developer',
  content: [{ type: 'input_text', text: `[From the app] ${why}` }]
})

/** Only once or not at all: "always" would be written in Codex's own rules, outside the app. */
export function codexAskOnlyOnce<T extends { params: unknown }>(request: T): T {
  const params = { ...Object(request.params), availableDecisions: ['accept', 'decline'] }
  // What runs, without the shell Codex puts around it: `answerCodexAsk` judges these same words.
  const command: unknown = params.command
  const inside = typeof command === 'string' ? unwrapCodexPowerShell(command) : null
  return { ...request, params: inside === null ? params : { ...params, command: inside } }
}
