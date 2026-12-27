import type { StructuredAgentSessionAttachContext } from '../acquisition/structured-agent-session-attach-context'
import type { StructuredAgentSessionAttachLock } from '../acquisition/structured-agent-session-attach-lock'
import { continuingStructuredAgentSessionCompilerPermission } from '../delivery/structured-agent-session-handing-over'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import {
  agentChatPermissionModes,
  savedChatPermissionMode
} from '../../../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { AgentChatPermissionChoice } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode'
import type { StructuredAgentSessionHostDeps } from '../host/structured-agent-session-host-types'

/** null for unregistered agents or agents without permission modes. */
export async function structuredAgentSessionLaunchPermission(
  deps: Pick<StructuredAgentSessionHostDeps, 'agents' | 'toolFreeSession'>,
  record: Pick<AgentSessionRecord, 'sessionId' | 'provider' | 'permissionMode'>
): Promise<AgentChatPermissionChoice | null> {
  return structuredAgentSessionImmediatePermission(deps, record)
}

/** A synchronous admission read for providers whose modes need no model-catalog evidence. */
export function structuredAgentSessionImmediatePermission(
  deps: Pick<StructuredAgentSessionHostDeps, 'agents' | 'toolFreeSession'>,
  record: Pick<AgentSessionRecord, 'sessionId' | 'provider' | 'permissionMode'>
): AgentChatPermissionChoice | null {
  const support = agentChatPermissionModes(record.provider)
  if (!support || !deps.agents.definition(record.provider)) {
    return null
  }
  // poe2: every AI's program always asks; the app answers it by the chat's mode (poe2/access).
  return 'ask'
}

/** poe2: the mode the person sees and the app answers by, which the program itself is not told. */
export function structuredAgentSessionShownPermission(
  deps: Pick<StructuredAgentSessionHostDeps, 'agents' | 'toolFreeSession'>,
  record: Pick<AgentSessionRecord, 'sessionId' | 'provider' | 'permissionMode'>
): AgentChatPermissionChoice | null {
  const support = agentChatPermissionModes(record.provider)
  const mode = support && savedChatPermissionMode(support, record.permissionMode)
  return structuredAgentSessionImmediatePermission(deps, record) && (mode === 'own' ? 'ask' : mode)
}

/** Only the exact live, positively unwritten input pins its acquisition compiler to Auto. */
export function structuredAgentSessionInputCompilerPermission(
  journal: Parameters<typeof continuingStructuredAgentSessionCompilerPermission>[0] | undefined,
  startedFor?: string
): 'auto' | undefined {
  return journal && startedFor
    ? continuingStructuredAgentSessionCompilerPermission(journal, startedFor)
    : undefined
}

/** Read the live continuation at invocation, before ordinary asynchronous launch resolution. */
export function structuredAgentSessionAttachPermission(
  context: Pick<StructuredAgentSessionAttachContext, 'deps' | 'sessions'>,
  options: { startedFor?: string },
  lock: Pick<StructuredAgentSessionAttachLock, 'wait'>
): (record: AgentSessionRecord) => Promise<AgentChatPermissionChoice | undefined> {
  return async (record) =>
    structuredAgentSessionInputCompilerPermission(
      context.sessions.get(record.sessionId)?.journal,
      options.startedFor
    ) ??
    (await lock.wait(structuredAgentSessionLaunchPermission(context.deps, record))) ??
    undefined
}
