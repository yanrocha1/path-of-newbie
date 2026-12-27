import type { CodexAppServerServerRequest } from '../../app-server/codex-app-server-connection-types'
import {
  CODEX_DYNAMIC_TOOL_CALL_METHOD,
  disposeCodexServerRequest
} from '../prompts/codex-server-request-disposition'
import { runAppTool } from '../../../poe2/app-tools'
import { CodexChanges } from '../../../poe2/access/codex-changes'
import { answerCodexAsk, codexAskOnlyOnce, codexRefusalTold } from '../../../poe2/ai/codex-asks'
import { codexRequest } from '../../../poe2/access/requests'
import type { CodexJournalTranslationAdmission } from '../journal/codex-structured-journal-contracts'
import * as codexRewind from '../threads/codex-structured-rewind'
import type { CodexSession, CodexStructuredSessionEvent } from './codex-structured-session-state'
import { readCodexThreadId } from '../../app-server/codex-structured-thread-facts'

// poe2: the files of each change, which Codex names before it asks.
const changesOf = new WeakMap<CodexSession, CodexChanges>()
function changesIn(session: CodexSession): CodexChanges {
  const changes = changesOf.get(session) ?? new CodexChanges()
  changesOf.set(session, changes)
  return changes
}

type EmitCodexEvent = (
  session: CodexSession,
  event: CodexStructuredSessionEvent
) => CodexJournalTranslationAdmission

export function translateCodexNotification(input: {
  sessionId: string
  session: CodexSession
  method: string
  params: unknown
  observedAt?: number
  dispatchSequenceAtReceipt?: number
  emit: EmitCodexEvent
}): CodexJournalTranslationAdmission {
  const { sessionId, session, method, params, observedAt, dispatchSequenceAtReceipt } = input
  codexRewind.observeCodexRewindActivity(session, method, params)
  session.turnOpenWaits.observe(session.threadId, method, params)
  return deliverCodexNotification(
    sessionId,
    session,
    method,
    params,
    input.emit,
    observedAt,
    dispatchSequenceAtReceipt
  )
}

export function deliverCodexNotification(
  sessionId: string,
  session: CodexSession | undefined,
  method: string,
  params: unknown,
  emit: EmitCodexEvent,
  observedAt?: number,
  dispatchSequenceAtReceipt?: number
): CodexJournalTranslationAdmission {
  if (!session) {
    return { accepted: true }
  }
  changesIn(session).note(method, params)
  const threadId = readCodexThreadId(params) ?? session.threadId
  // Settle echoes in the translator, where replay-stable ordinals are assigned.
  return emit(session, {
    type: 'notification',
    sessionId,
    threadId,
    method,
    params,
    ...(observedAt !== undefined ? { observedAt } : {}),
    ...(dispatchSequenceAtReceipt !== undefined ? { dispatchSequenceAtReceipt } : {})
  })
}

export function deliverCodexServerRequest(
  sessionId: string,
  session: CodexSession | undefined,
  asked: CodexAppServerServerRequest,
  emit: EmitCodexEvent
): CodexJournalTranslationAdmission {
  if (!session) {
    return { accepted: true }
  }
  const isHelperAsk =
    session.readOnly === 'game-helper' && codexRequest(asked.method, asked.params, []) !== null
  const request = isHelperAsk ? codexAskOnlyOnce(asked) : asked
  // poe2: the app answers by the conversation's mode; what it leaves open becomes the person's card.
  const answer = isHelperAsk ? answerCodexAsk(sessionId, asked, changesIn(session)) : null
  if (answer) {
    session.connection.respond(request.id, { decision: answer.decision })
    if (answer.why) {
      const items = [codexRefusalTold(answer.why)]
      void session.connection
        .request('thread/inject_items', { threadId: session.threadId, items })
        .catch(() => console.warn('[poe2] Codex was not told why the app refused'))
    }
    return { accepted: true }
  }
  // poe2: the app's own tools; the conversation already shows the call as its own item.
  if (session.readOnly === 'game-helper' && request.method === CODEX_DYNAMIC_TOOL_CALL_METHOD) {
    const call = request.params as { tool?: unknown; arguments?: unknown } | undefined
    void runAppTool(String(call?.tool), call?.arguments, sessionId).then(({ text, ok }) =>
      session.connection.respond(request.id, {
        contentItems: [{ type: 'inputText', text }],
        success: ok
      })
    )
    return { accepted: true }
  }
  const disposition = disposeCodexServerRequest(
    session.prompts,
    session.connection,
    request,
    session.readOnly ?? null
  )
  const threadId = readCodexThreadId(request.params) ?? session.threadId
  if (disposition.kind === 'responded') {
    const admission = emit(session, {
      type: 'server-request',
      sessionId,
      threadId,
      method: request.method,
      params: request.params
    })
    if (!admission.accepted) {
      void session.forceCloseUnexpected?.(
        new Error(
          `Codex server request ${request.method} could not be durably recorded (${admission.reason})`
        )
      )
    }
    return admission
  }
  const prompt = disposition.prompt
  const admission = emit(session, {
    type: 'prompt',
    sessionId,
    threadId: prompt.threadId,
    method: request.method,
    params: request.params,
    codexItemId: prompt.codexItemId,
    promptKey: prompt.promptKey
  })
  if (!admission.accepted) {
    session.prompts.forget(prompt)
    session.connection.respondWithError(
      request.id,
      -32001,
      `Orca could not durably record ${request.method} prompt (${admission.reason})`
    )
  }
  return admission
}

export function deliverCodexUnhandledFrame(
  sessionId: string,
  session: CodexSession | undefined,
  kind: string,
  payload: unknown,
  emit: EmitCodexEvent
): CodexJournalTranslationAdmission {
  if (!session) {
    return { accepted: true }
  }
  const admission = emit(session, {
    type: 'provider-frame',
    sessionId,
    threadId: readCodexThreadId(payload) ?? session.threadId,
    kind,
    payload
  })
  if (!admission.accepted) {
    // Unhandled frames have no replay cursor; recover the provider rather than drop diagnostics.
    void session.forceCloseUnexpected?.(
      new Error(`Codex provider frame ${kind} could not be durably recorded (${admission.reason})`)
    )
  }
  return admission
}
