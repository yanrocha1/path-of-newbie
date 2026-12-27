import type { AgentJournalRenderItem } from '../../agent-session/journal/agent-session-journal-types'
import { documentTool } from '../app-tools'
import { documentIn, type DocumentReceipt } from './kept-document'

type Row = Pick<AgentJournalRenderItem, 'itemId' | 'body' | 'turnScope' | 'agentId'>

export type DocumentPlaces = {
  readonly under: readonly (readonly [answerId: string, made: readonly DocumentReceipt[]])[]
  /** The stamps of those with no words after them yet: their card shows where they were made. */
  readonly loose: readonly string[]
}

/** One card for each page of a turn, under its last words that came after it was begun. */
export function documentPlaces(items: readonly Row[]): DocumentPlaces {
  type Turn = {
    answerId: string | null
    under: number
    readonly made: Map<string, { first: string; now: DocumentReceipt }>
  }
  const turns = new Map<string, Turn>()
  for (const { itemId, body, turnScope, agentId } of items) {
    if (agentId !== undefined || turnScope?.kind !== 'turn') {
      continue
    }
    const key = turnScope.turnItemId
    const turn = turns.get(key) ?? { answerId: null, under: 0, made: new Map() }
    turns.set(key, turn)
    if (body.kind === 'tool-call' && documentTool(body.name) !== null) {
      const now = documentIn(body.output?.head ?? '')
      if (now) {
        turn.made.set(now.id, { first: turn.made.get(now.id)?.first ?? now.stamp, now })
      }
    } else if (
      body.kind === 'message' &&
      body.role === 'assistant' &&
      turn.made.size > 0 &&
      body.blocks.some((block) => block.type === 'text' && block.text.trim() !== '')
    ) {
      turn.answerId = itemId
      turn.under = turn.made.size
    }
  }
  const all = [...turns.values()]
  return {
    under: all.flatMap(({ answerId, under, made }) =>
      answerId === null
        ? []
        : [[answerId, [...made.values()].slice(0, under).map(({ now }) => now)] as const]
    ),
    loose: all.flatMap(({ answerId, under, made }) =>
      [...made.values()].slice(answerId === null ? 0 : under).map(({ first }) => first)
    )
  }
}
