import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { documentReceipt } from '../../../../shared/poe2/documents'
import type { tellAnswer } from '../chat/pretend-answer.fixture-data'

export type Made = readonly [id: string, title: string]

const TURN = 'pretend-pages'
const WORDS = {
  pt: ['Monta também os outros dois?', 'Pronto. Estão todos aqui embaixo.'],
  en: ['Can you make the other two as well?', 'Done. They are all below.']
} as const

/** An answer that made these pages, with the rows a real one leaves. */
export const tellPages =
  (made: readonly Made[]): typeof tellAnswer =>
  (language, epoch, tell) => {
    const startedAt = Date.now()
    const [asked, answer] = WORDS[language]
    const bodies: AgentJournalRenderItem['body'][] = [
      { kind: 'message', role: 'user', blocks: [{ type: 'text', text: asked }] },
      {
        kind: 'turn',
        turnId: TURN,
        state: 'completed',
        outcome: 'success',
        userItemId: `${TURN}-0`,
        startedAt,
        completedAt: startedAt + 14_000
      },
      ...made.map(([id, title], at) => {
        const head = documentReceipt({ id, title, stamp: `s${at}` })
        return {
          kind: 'tool-call' as const,
          name: 'mcp__game_files__documents',
          input: {},
          callId: `call-${at}`,
          state: 'completed' as const,
          output: { head, byteLength: head.length, digest: '', truncated: false }
        }
      }),
      { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text: answer }] }
    ]
    const items = bodies.map((body, at) => ({
      itemId: body.kind === 'turn' ? TURN : `${TURN}-${at}`,
      revision: 1,
      sequence: 101 + at,
      observedAt: startedAt + at,
      ...(body.kind !== 'turn' && { turnScope: { kind: 'turn' as const, turnItemId: TURN } }),
      body
    }))
    setTimeout(() =>
      tell({
        ok: true,
        id: '1',
        _meta: { runtimeId: 'here' },
        result: {
          type: 'batch',
          sessionId: 'witch',
          fence: 1,
          batch: {
            cursor: { epoch, sequence: 100 + items.length },
            items,
            removedItemIds: [],
            submissions: []
          }
        }
      })
    )
    return { unsubscribe: () => undefined }
  }
