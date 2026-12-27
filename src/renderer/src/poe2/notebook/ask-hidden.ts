import { beginStructuredAgentLaunchSettlement } from '@/lib/agent-session/launch/continuation/structured-agent-launch-settlement'
import { closeStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-close'
import { useAppStore } from '@/store'
import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { AiEntry } from '../ai/ai-registry'
import { COMPANION_WORKSPACE_ID } from '../chat/companion-workspace'
import { deleteSession } from '../chat/delete-chat'
import { readMessages } from '../chat/read-messages'
import { checkInstalled } from '../chat/use-account'
import {
  savePreferences,
  updatePreferences,
  usePoe2Preferences,
  type AiOptions
} from '../preferences/preferences-store'
import { localStatusFeed } from '../windows/shown-chat'

const LOOK_EVERY_MS = 1_000
const MOST_WAIT_MS = 4 * 60_000

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, ms)
    signal.addEventListener('abort', stop, { once: true })
  })
}

async function answerOf(sessionId: string, signal: AbortSignal): Promise<string> {
  const until = Date.now() + MOST_WAIT_MS
  while (Date.now() < until) {
    await pause(LOOK_EVERY_MS, signal)
    const status = localStatusFeed().getSnapshot().get(sessionId)?.status
    if (status === 'attention') {
      throw new Error('the AI asked for something instead of answering')
    }
    if (status === 'idle') {
      const said = (await readMessages(sessionId)).findLast(({ from }) => from === 'ai')
      if (said) {
        return said.text
      }
    }
  }
  throw new Error('the AI took too long')
}

async function erase(sessionId: string): Promise<void> {
  const tab = useAppStore
    .getState()
    .unifiedTabsByWorktree[COMPANION_WORKSPACE_ID]?.find(({ entityId }) => entityId === sessionId)
  await closeStructuredAgentSession({ kind: 'local' }, sessionId).catch(() => undefined)
  if (await deleteSession(sessionId, tab?.id)) {
    const { learnChats } = usePoe2Preferences.getState()
    updatePreferences({ learnChats: learnChats.filter((id) => id !== sessionId) })
  }
}

/** Those the app closed in the middle of. */
export async function eraseLearnChats(): Promise<void> {
  for (const id of usePoe2Preferences.getState().learnChats) {
    await erase(id)
  }
}

/** One question to the person's AI in a conversation of its own, which nobody sees and is erased after.
 *  It may do nothing on the PC: whatever it asks for ends it. */
export async function askHidden(
  { ai, launchOptions }: { readonly ai: AiEntry; readonly launchOptions: AiOptions },
  question: string,
  signal: AbortSignal
): Promise<string> {
  // The AI starts from this file.
  await savePreferences()
  if (!(await checkInstalled(ai))) {
    throw new Error('the program of the AI is not there')
  }
  signal.throwIfAborted()
  let tellNamed = (_isNamed: boolean): void => {}
  const createAfter = new Promise<boolean>((resolve) => {
    tellNamed = resolve
  })
  const handle = beginStructuredAgentLaunchSettlement(
    COMPANION_WORKSPACE_ID,
    ai.agent,
    {
      requestId: createNonSecureContextUuid(),
      prompt: question,
      launchOptions: { ...launchOptions, [AGENT_CHAT_PERMISSION_MODE_OPTION_ID]: 'ask' },
      executionHostId: LOCAL_EXECUTION_HOST_ID
    },
    { activate: false, signal, createAfter }
  )
  const { learnChats } = usePoe2Preferences.getState()
  updatePreferences({ learnChats: [...learnChats, handle.sessionId] })
  // An app closed before the file names it would show it as the person's own at the next opening.
  savePreferences().then(
    () => tellNamed(true),
    () => tellNamed(false)
  )
  try {
    const outcome = await handle.settlement
    if (outcome.kind !== 'structured') {
      throw new Error(`the conversation did not begin: ${outcome.kind}`)
    }
    return await answerOf(handle.sessionId, signal)
  } finally {
    await erase(handle.sessionId)
  }
}
