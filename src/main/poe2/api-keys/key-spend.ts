import type { KeySpendTold } from '../../../shared/poe2/api-keys/api-keys'
import type { SessionUpdate } from '../../acp/generated/acp-protocol.generated'
import { KEY_AGENT } from './key-agent'

const spent = new Map<string, KeySpendTold>()

/** The last count OpenCode gave of each conversation, which it gives again when one is reopened. */
export function noteSpend(agent: string, sessionId: string, update: SessionUpdate): void {
  if (agent !== KEY_AGENT || update.sessionUpdate !== 'usage_update') {
    return
  }
  const { cost, used } = update
  // Zero is what it says of a model whose price it does not know: never "free" on a paid key.
  const dollars = cost?.currency === 'USD' && cost.amount > 0 ? cost.amount : null
  spent.set(sessionId, { tokens: used, dollars })
}

export const spendOf = (sessionId: string): KeySpendTold | null => spent.get(sessionId) ?? null
