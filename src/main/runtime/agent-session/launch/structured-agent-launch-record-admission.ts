// A launch's record: it exists, belongs to the agent, runs on this host, and pins what the agent drives.
import type { ReadOnlySessionMode } from '../../../bots/bot-look-around-policy'
import { assertPoe2AllowedAiAgent, assertPoe2GameHelperMode } from '../../../poe2/ai/allowed-agents'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { isNativeLocalLocation } from '../../../../shared/execution-host/execution-host'
import type { StructuredAgentDefinition } from '../../../native-chat/agent-session-wire/providers/structured-agent-definition'
import { agentDrivesSession } from '../../../native-chat/agent-session-wire/providers/structured-agent-session-provider-support'
import type { AgentSessionRecordStore } from '../records/agent-session-record-store'

export function admittedRecord(
  definition: StructuredAgentDefinition,
  sources: {
    store: Pick<AgentSessionRecordStore, 'selectWritableRecord' | 'requireWritableRecord'>
    readOnlySession?: (sessionId: string) => ReadOnlySessionMode | null
  },
  sessionId: string
): AgentSessionRecord {
  const { store } = sources
  // poe2: reject any disallowed AI provider or missing game-helper lock before admitting a session.
  assertPoe2AllowedAiAgent(definition.agent)
  assertPoe2GameHelperMode(definition.agent, sources.readOnlySession?.(sessionId) ?? null)
  if (store.selectWritableRecord(sessionId).kind === 'missing') {
    throw new Error(`no durable agent-session record for ${sessionId}`)
  }
  const record = store.requireWritableRecord(sessionId)
  if (record.provider !== definition.agent) {
    throw new Error(`session ${sessionId} is a ${record.provider} session`)
  }
  const { location } = record
  // A session pinned elsewhere belongs to that host; local launch would create a second provider-session writer.
  if (!isNativeLocalLocation(location)) {
    throw new Error(
      `${definition.agent} structured sessions run on the local host, not ${location.executionHostId}`
    )
  }
  const agents = { definition: (agent: string) => (agent === definition.agent ? definition : null) }
  if (!agentDrivesSession(agents, record)) {
    const pin = definition.accountHomeVariable ?? definition.accountLocatorKind
    throw new Error(
      `session ${sessionId}'s account home or handles are not ${definition.agent}'s: its sessions pin ${pin} and hold ${definition.handleTransport} handles`
    )
  }
  return record
}
