import {
  AGENT_SESSION_RESTART_CONTINUATION_MESSAGE,
  AGENT_SESSION_RESTART_CONTINUATION_NOTE,
  AGENT_SESSION_RESTART_CONTINUATION_REFUSED_NOTE,
  AGENT_SESSION_RESTART_CONTINUATION_UNCONFIRMED_NOTE,
  AGENT_SESSION_RESTART_NOT_CONNECTED_NOTE,
  AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE
} from '../agent-session/lifecycle/stopping/agent-session-restart-continuation'

/** `asked`: what Orca wrote to the AI in the person's place, when they pressed to go on. `told`: its note
 *  that it did, which says the same again. */
export type RestartWords = 'asked' | 'told' | 'refused' | 'unconfirmed'

const NOTES = new Map<string, RestartWords>([
  [AGENT_SESSION_RESTART_CONTINUATION_NOTE, 'told'],
  [AGENT_SESSION_RESTART_CONTINUATION_REFUSED_NOTE, 'refused'],
  [AGENT_SESSION_RESTART_NOT_CONNECTED_NOTE, 'refused'],
  [AGENT_SESSION_RESTART_CONTINUATION_UNCONFIRMED_NOTE, 'unconfirmed']
])

/** What Orca keeps in a conversation, in English and by its own name, about going on after the app
 *  closed. Null for anything else. */
export function restartWords(from: 'user' | 'system', text: string): RestartWords | null {
  const words = text.trim()
  if (from === 'system') {
    return NOTES.get(words) ?? null
  }
  const isAsked =
    words === AGENT_SESSION_RESTART_CONTINUATION_MESSAGE ||
    // More may follow, about a question left open.
    words.startsWith(AGENT_SESSION_RESTART_WORK_CONTINUATION_MESSAGE)
  return isAsked ? 'asked' : null
}
