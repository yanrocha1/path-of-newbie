import { useEffect } from 'react'
import { create } from 'zustand'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import {
  accessRank,
  isAgentChatPermissionMode
} from '../../../../shared/agent-launch/permissions/agent-chat-permission-values'
import type { AgentSessionOptionsResult } from '../../../../shared/agent-session/options/protocol/agent-session-options-result'
import { withTimeout } from '../../../../shared/concurrency/promise-timeout-fallback'
import type { AiAccessMode, AiAccessNotice, AiAccessState } from '../../../../shared/poe2/ai-access'

type Store = {
  /** Null until main answers. */
  state: AiAccessState | null
  /** The mode picked for the conversation that is about to begin; null for the usual one. */
  next: AiAccessMode | null
}

export const useAiAccess = create<Store>(() => ({ state: null, next: null }))

let stop: (() => void) | null = null

/** Main keeps it; every screen that shows it calls this. */
export function useAiAccessRead(): AiAccessState | null {
  useEffect(() => {
    if (stop) {
      return
    }
    stop = window.api.poe2AiAccess.onChanged((state) => useAiAccess.setState({ state }))
    void window.api.poe2AiAccess
      .getState()
      .then((state) => useAiAccess.setState((now) => (now.state ? now : { state })))
      .catch(() => {
        stop?.()
        stop = null
      })
  }, [])
  return useAiAccess((store) => store.state)
}

export async function tellNotices(notices: readonly AiAccessNotice[]): Promise<void> {
  await window.api.poe2AiAccess.told(notices)
  useAiAccess.setState(({ state }) => ({
    state: state && {
      ...state,
      fullAccessTold: state.fullAccessTold || notices.includes('full-access'),
      freeModelTold: state.freeModelTold || notices.includes('free-model')
    }
  }))
}

/** What a new conversation begins with; the pick of the one before does not go along. `atMost`: of the
 *  one it goes on from, when the app begins it and nobody sees what access it gets. */
export function takeNextMode(atMost?: AiAccessMode): AiAccessMode {
  const { state, next } = useAiAccess.getState()
  useAiAccess.setState({ next: null })
  const mode = next ?? state?.newChatMode ?? 'ask'
  return atMost !== undefined && accessRank(mode) > accessRank(atMost) ? atMost : mode
}

const MODE_WAITS_MS = 5_000

/** How much a conversation lets its AI do; asking for everything when it cannot be read. */
export async function modeOfChat(sessionId: string): Promise<AiAccessMode> {
  const mode = await withTimeout(
    callStructuredAgentSession<AgentSessionOptionsResult>(
      { kind: 'local' },
      'agentSession.options',
      { sessionId }
    ).then(({ current }) => current.permissionMode),
    MODE_WAITS_MS,
    undefined
  )
  return isAgentChatPermissionMode(mode) ? mode : 'ask'
}
