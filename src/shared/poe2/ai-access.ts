// poe2: how much the AI may do on its own. Each conversation has its mode; main keeps the rest.
import type { AgentChatPermissionMode } from '../agent-launch/permissions/agent-chat-permission-values'

/** Orca's own four: ask, accept-edits, auto and full-access. */
export type AiAccessMode = AgentChatPermissionMode

export type AiAccessState = {
  /** The mode a new conversation starts with. */
  readonly newChatMode: AiAccessMode
  /** The person read what full access means and still wanted it. */
  readonly fullAccessTold: boolean
  /** The person was told that a free model may keep the conversation, files included. */
  readonly freeModelTold: boolean
}

export const AI_ACCESS_NOTICES = ['full-access', 'free-model'] as const
export type AiAccessNotice = (typeof AI_ACCESS_NOTICES)[number]

export function isAiAccessNotice(value: unknown): value is AiAccessNotice {
  return AI_ACCESS_NOTICES.some((notice) => notice === value)
}

export const AI_ACCESS_REQUESTS = {
  getState: 'poe2-ai-access:get-state',
  setNewChatMode: 'poe2-ai-access:set-new-chat-mode',
  told: 'poe2-ai-access:told'
} as const

export const AI_ACCESS_CHANGED = 'poe2-ai-access:changed'

export type Poe2AiAccessApi = {
  getState: () => Promise<AiAccessState>
  setNewChatMode: (mode: AiAccessMode) => Promise<void>
  /** The person accepted these notices, by a click. */
  told: (notices: readonly AiAccessNotice[]) => Promise<void>
  onChanged: (callback: (state: AiAccessState) => void) => () => void
}
