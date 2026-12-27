import { isAiHere } from '../../../../shared/poe2/ais-here'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import claudeLogo from '../assets/ia/claude.svg'
import keyLogo from '../assets/ia/key.svg'
import openaiLogo from '../assets/ia/openai.svg'
import opencodeLogo from '../assets/ia/opencode.svg'
import { GEMINI_ENTRY } from './gemini/gemini-entry'

/** The one place an AI is registered, in the order offered: first the one that needs no account. */
const AI_ENTRIES = [
  { id: 'opencode', agent: 'opencode', name: 'OpenCode', logo: opencodeLogo, account: 'free' },
  { id: 'chatgpt', agent: 'codex', name: 'ChatGPT', logo: openaiLogo, account: 'codex' },
  { id: 'claude', agent: 'claude', name: 'Claude', logo: claudeLogo, account: 'claude' },
  GEMINI_ENTRY,
  {
    id: 'key',
    agent: 'opencode2',
    name: 'OpenCode API',
    by: 'DeepSeek, OpenRouter, Google',
    logo: keyLogo,
    account: 'key'
  }
] as const satisfies readonly {
  id: string
  /** Orca's agent that runs the conversation. */
  agent: TuiAgent
  name: string
  logo: string
  /** Whose official sign-in the AI uses; `free` needs none, and `key` a key of the person's own. */
  account: 'free' | 'codex' | 'claude' | 'antigravity' | 'key'
  /** The program the AI comes by, or the companies, when its name is another. */
  by?: string
}[]

export type AiId = (typeof AI_ENTRIES)[number]['id']
export type AiEntry = (typeof AI_ENTRIES)[number]

/** Also those this version leaves out, whose conversations are still kept. */
export const EVERY_AI: readonly AiEntry[] = AI_ENTRIES
export const AIS: readonly AiEntry[] = EVERY_AI.filter(({ agent }) => isAiHere(agent))
export const DEFAULT_AI_ID: AiId = 'opencode'

/** One of the app's, in this version or not: what is saved of it is never dropped. */
export function isAiId(value: unknown): value is AiId {
  return AI_ENTRIES.some((entry) => entry.id === value)
}

export function aiById(id: AiId): AiEntry {
  return AI_ENTRIES.find((entry) => entry.id === id) ?? AI_ENTRIES[0]
}
