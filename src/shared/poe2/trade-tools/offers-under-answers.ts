import type { AgentJournalRenderItem } from '../../agent-session/journal/agent-session-journal-types'
import { givesTradeLinks } from '../app-tools'
import { tradeOffersIn, type TradeOffer } from './link-receipt'

type Row = Pick<AgentJournalRenderItem, 'itemId' | 'body' | 'turnScope' | 'agentId'>

export type OffersUnderAnswer = readonly [answerId: string, offers: readonly TradeOffer[]]

/** The links of each turn go under its last words that came after them: the conversation stops there, and
 *  a long answer would push them out of sight. */
export function offersUnderAnswers(items: readonly Row[]): readonly OffersUnderAnswer[] {
  type Turn = { answerId: string | null; told: number; readonly links: Map<string, TradeOffer> }
  const turns = new Map<string, Turn>()
  for (const { itemId, body, turnScope, agentId } of items) {
    if (agentId !== undefined || turnScope?.kind !== 'turn') {
      continue
    }
    const key = turnScope.turnItemId
    const turn = turns.get(key) ?? { answerId: null, told: 0, links: new Map() }
    turns.set(key, turn)
    if (body.kind === 'tool-call' && givesTradeLinks(body.name)) {
      tradeOffersIn(body.output?.head ?? '').forEach((offer) => turn.links.set(offer.link, offer))
    } else if (
      body.kind === 'message' &&
      body.role === 'assistant' &&
      turn.links.size > 0 &&
      body.blocks.some((block) => block.type === 'text' && block.text.trim() !== '')
    ) {
      turn.answerId = itemId
      turn.told = turn.links.size
    }
  }
  return [...turns.values()].flatMap(({ answerId, told, links }) =>
    answerId === null ? [] : [[answerId, [...links.values()].slice(0, told)] as const]
  )
}
