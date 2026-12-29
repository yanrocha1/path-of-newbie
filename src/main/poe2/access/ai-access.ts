import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { isAgentChatPermissionMode } from '../../../shared/agent-launch/permissions/agent-chat-permission-values'
import type { AiAccessMode, AiAccessNotice, AiAccessState } from '../../../shared/poe2/ai-access'
import { accessInstructions } from '../../../shared/poe2/access-instructions'
import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '../../../shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { decideAccess, type AccessAnswer, type AccessRequest } from './decide'
import type { ProtectedPlaces } from './protected-places'

/** In the app's data, which no AI may reach: it could give itself more. */
export const AI_ACCESS_FILE = 'ai-access.json'

/** The conversation as its record says; null when there is none. */
export type ChatOfAccess = {
  provider: string
  permissionMode?: unknown
  options?: { model?: string; serviceTier?: string }
} | null

/** It talks and uses the app's own tools; its service refuses it with the PC's. */
export const isFreeAi = (provider: string | undefined): boolean => provider === 'opencode'

const STRICT: AiAccessState = { newChatMode: 'ask', fullAccessTold: false, freeModelTold: false }

function savedState(file: string): AiAccessState {
  try {
    const saved: Record<string, unknown> | null = JSON.parse(readFileSync(file, 'utf8'))
    const fullAccessTold = saved?.fullAccessTold === true
    const mode = saved?.newChatMode
    return {
      // Full access without its warning was not chosen here.
      newChatMode:
        isAgentChatPermissionMode(mode) && (mode !== 'full-access' || fullAccessTold)
          ? mode
          : 'ask',
      fullAccessTold,
      freeModelTold: saved?.freeModelTold === true
    }
  } catch {
    return STRICT
  }
}

/** How much each conversation's AI may do, and the one place that answers it. */
export class AiAccess {
  private readonly file: string
  private saved: AiAccessState
  private freeFolders: readonly string[] = []

  constructor(
    private readonly options: {
      userDataDir: string
      places: Omit<ProtectedPlaces, 'cwd'>
      cwd: () => string
      onChanged?: (state: AiAccessState) => void
    }
  ) {
    this.file = path.join(options.userDataDir, AI_ACCESS_FILE)
    this.saved = savedState(this.file)
  }

  state(): AiAccessState {
    return this.saved
  }

  setNewChatMode(newChatMode: AiAccessMode): void {
    if (newChatMode === 'full-access' && !this.saved.fullAccessTold) {
      throw new Error('Full access needs the person to read its warning first')
    }
    this.change({ ...this.saved, newChatMode })
  }

  told(notices: readonly AiAccessNotice[]): void {
    this.change({
      ...this.saved,
      fullAccessTold: this.saved.fullAccessTold || notices.includes('full-access'),
      freeModelTold: this.saved.freeModelTold || notices.includes('free-model')
    })
  }

  /** The folders the AI reads without asking, as the person last left them. */
  setFreeFolders(folders: readonly string[]): void {
    this.freeFolders = folders
  }

  /** The free AI's makers may keep what it reads, and the person was not told yet. */
  owesFreeModelNotice(chat: ChatOfAccess): boolean {
    return !this.saved.freeModelTold && isFreeAi(chat?.provider)
  }

  /** What the conversation's record says, or asking for everything: "own" is not a mode here. The free
   *  AI has no tool of the PC, so no mode of its opens anything. */
  modeOf(chat: ChatOfAccess): AiAccessMode {
    const mode = chat?.permissionMode
    if (
      isFreeAi(chat?.provider) ||
      !isAgentChatPermissionMode(mode) ||
      (mode === 'full-access' && !this.saved.fullAccessTold)
    ) {
      return 'ask'
    }
    return mode
  }

  decide(chat: ChatOfAccess, request: AccessRequest): AccessAnswer {
    return decideAccess({
      mode: this.modeOf(chat),
      request,
      places: { ...this.options.places, cwd: this.options.cwd() },
      freeFolders: this.freeFolders
    })
  }

  get homes(): readonly string[] {
    return this.options.places.homes
  }

  /** Where a conversation's commands run when they name no folder. */
  get workspace(): string {
    return this.options.cwd()
  }

  get folders(): readonly string[] {
    return this.freeFolders
  }

  private change(next: AiAccessState): void {
    this.saved = next
    const draft = `${this.file}.tmp`
    writeFileSync(draft, JSON.stringify(next), 'utf8')
    renameSync(draft, this.file)
    this.options.onChanged?.(next)
  }
}

let current: AiAccess | null = null
let chatOf: (sessionId: string) => ChatOfAccess = () => null

export function setAiAccess(access: AiAccess | null): void {
  current = access
}

export function aiAccess(): AiAccess | null {
  return current
}

/** Where the conversations' records are, given once by the host that keeps them. */
export function setChatsOfAccess(read: (sessionId: string) => ChatOfAccess): void {
  chatOf = read
}

export function chatOfAccess(sessionId: string): ChatOfAccess {
  return chatOf(sessionId)
}

/** What each AI's own door asks before anything happens. Without the holder nothing is allowed. */
export function decideForChat(sessionId: string, request: AccessRequest): AccessAnswer {
  return (
    current?.decide(chatOf(sessionId), request) ?? {
      does: 'deny',
      why: 'The app cannot check this now. Answer in the chat instead.'
    }
  )
}

/** Without the holder, the one that opens nothing. */
export const chatMode = (sessionId: string): AiAccessMode =>
  current?.modeOf(chatOf(sessionId)) ?? 'ask'

export const hasFullAccess = (sessionId: string): boolean => chatMode(sessionId) === 'full-access'

/** What a new conversation begins with, unless its first message says a mode of its own. */
export function withAccessMode(
  options: Record<string, string> | undefined
): Record<string, string> {
  return {
    ...options,
    [AGENT_CHAT_PERMISSION_MODE_OPTION_ID]: current?.state().newChatMode ?? 'ask'
  }
}

/** Which AI answers there, as Orca calls it. */
export const providerOf = (sessionId: string): string | undefined => chatOf(sessionId)?.provider

/** What the AI is told of its own reach, ahead of a message. */
export function accessTold(sessionId: string): string | null {
  const chat = chatOf(sessionId)
  return current && !isFreeAi(chat?.provider)
    ? accessInstructions({
        mode: current.modeOf(chat),
        home: current.homes.at(-1) ?? null,
        freeFolders: current.folders
      })
    : null
}
