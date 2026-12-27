import { AI_KEY_VARIABLES } from '@orca/process-host/ai-child-env'
import { appToolNames } from '../../../shared/poe2/app-tools'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'
import { pcToolNames } from '../../../shared/poe2/pc-tools'
import { providerOfModel, type KeyProviderId } from '../../../shared/poe2/api-keys/providers'
import { chatOfAccess } from '../access/ai-access'
import { limitsV2 } from '../ai/opencode'
import { KEY_AGENT } from './key-agent'
import { closeKeyState, openKeyState } from './key-state'
import { apiKeys } from './key-store'
import { OFFICIAL_ADDRESSES } from './official-addresses'

/** 2.x only (the agent refuses older ones). One provider, its official address, and the key by the
 *  name of its variable. Nothing here changes from one launch to the next with the same model. */
export function keyedConfig(provider: KeyProviderId, model?: string): string {
  const limits = limitsV2([...appToolNames(`${GAME_FILES_SERVER}_`), ...pcToolNames()])
  return JSON.stringify({
    enabled_providers: [provider],
    ...(model ? { model } : {}),
    providers: {
      [provider]: {
        settings: {
          apiKey: `{env:${AI_KEY_VARIABLES[provider]}}`,
          baseURL: OFFICIAL_ADDRESSES[provider]
        }
      }
    },
    ...limits,
    // What it does by itself, like shortening a long conversation, never on another paid model.
    agents: {
      ...limits.agents,
      ...(model ? { compaction: { model }, summary: { model } } : {})
    }
  })
}

/** The key and the settings that go with it, for this one launch. Without a conversation it is the
 *  listing of the models, with the key in use. */
export function keyedLaunchEnv(
  agent: string,
  sessionId?: string
): Record<string, string> | undefined {
  if (agent !== KEY_AGENT) {
    return undefined
  }
  const model = sessionId === undefined ? undefined : chatOfAccess(sessionId)?.options?.model
  const provider = sessionId === undefined ? apiKeys()?.active() : providerOfModel(model)
  if (sessionId !== undefined && !provider) {
    // Going on would let OpenCode choose, and the person pays for what it chooses.
    throw new Error('No model was chosen for the API key, so the AI was not started.')
  }
  const keys = apiKeys()
  const key = provider ? keys?.key(provider) : null
  if (!provider || !keys || !key) {
    throw new Error('Not signed in: the API key of this AI is not kept on this PC.')
  }
  return {
    XDG_STATE_HOME: openKeyState(keys.userDataDir, provider),
    [AI_KEY_VARIABLES[provider]]: key,
    OPENCODE_CONFIG_CONTENT: keyedConfig(provider, model)
  }
}

/** The model each conversation's program was opened with, which its settings say by name. */
const openedWith = new Map<string, string | undefined>()

/** Another model asks for another program, or its own tasks would stay on the one of before. */
export const needsNewProgram =
  (agent: () => string) =>
  (next: { sessionId: string; executionOptions?: { model?: string } }): boolean => {
    const model = next.executionOptions?.model
    return (
      agent() === KEY_AGENT &&
      model !== undefined &&
      openedWith.has(next.sessionId) &&
      openedWith.get(next.sessionId) !== model
    )
  }

type Delivered = { env?: Record<string, string>; release?: () => Promise<void> }

/** The launch with its key, or nothing of it left behind when there is none. */
export async function withKeyOf<T extends Delivered>(
  agent: string,
  sessionId: string,
  delivered: T
): Promise<T> {
  try {
    const keyed = keyedLaunchEnv(agent, sessionId)
    if (!keyed) {
      return delivered
    }
    openedWith.set(sessionId, chatOfAccess(sessionId)?.options?.model)
    return {
      ...delivered,
      env: { ...delivered.env, ...keyed },
      release: async () => {
        await Promise.all([delivered.release?.(), closeKeyState(keyed.XDG_STATE_HOME)])
      }
    }
  } catch (error) {
    await delivered.release?.()
    throw error
  }
}
