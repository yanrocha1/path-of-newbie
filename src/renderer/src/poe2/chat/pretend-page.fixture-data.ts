import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionHistoryPage } from '../../../../shared/agent-session/agent-session-wire'
import { agentSessionCompactionRow } from '../../../../shared/agent-session/conversation-context/agent-session-compaction'

// A conversation as the window receives it. 'tool' and 'shop' are what a tool of the app answered.
export type Said = readonly [
  'person' | 'ai' | 'shortened' | 'tool' | 'shop' | 'route' | 'filter' | 'sink' | 'jewel',
  string
]

export const BEGAN = Date.UTC(2026, 0, 5, 12)
export const CURSOR = { epoch: 'pretend', sequence: 99 }

const TOOLS = {
  shop: 'link_to_item',
  tool: 'try_changes',
  route: 'make_atlas_route',
  filter: 'set_loot_filter',
  sink: 'neversink_filter',
  jewel: 'set_jewel'
} as const

export function pageOf(sessionId: string, said: readonly Said[]): AgentSessionHistoryPage {
  const items = said.map(([from, text], at): AgentJournalRenderItem => ({
    itemId: `${sessionId}-${at}`,
    revision: 1,
    sequence: at + 1,
    observedAt: BEGAN + at * 60_000,
    body:
      from === 'shortened'
        ? agentSessionCompactionRow({ tokensBefore: 152_000, tokensAfter: 9800 })
        : from !== 'person' && from !== 'ai'
          ? {
              kind: 'tool-call',
              name: `mcp__game_files__${TOOLS[from]}`,
              input: {},
              state: 'completed',
              output: { head: text, byteLength: text.length, digest: '', truncated: false }
            }
          : {
              kind: 'message',
              role: from === 'person' ? 'user' : 'assistant',
              blocks: [{ type: 'text', text }]
            }
  }))
  return {
    sessionId,
    epoch: CURSOR.epoch,
    direction: 'tail',
    items,
    removedItemIds: [],
    submissions: [],
    window: { oldest: { ...CURSOR, sequence: 1 }, newest: CURSOR, nextCursor: CURSOR },
    liveCursor: CURSOR,
    hasOlder: false,
    hasNewer: false,
    queuedMessages: [],
    fence: 1
  }
}
