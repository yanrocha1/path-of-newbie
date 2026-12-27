import type { AgentSessionConversationOutlineEntry } from '../../../shared/agent-session/view/messages/agent-session-conversation-outline'

const TOOLS_OFF = [
  'hooks',
  'plugins',
  'remote_plugin',
  'unified_exec',
  // With a terminal it types into a program already allowed, and Codex asks nothing for that.
  'unified_exec_tty',
  'view_image',
  'image_generation',
  'apps',
  'browser_use',
  'in_app_browser',
  'computer_use',
  'multi_agent',
  'memories'
]

/** For the program itself, before its command: Codex downloads and deletes the person's plugins, to
 *  match their account, as soon as it starts, long before a conversation's own settings count. */
export const CODEX_HELPER_PROGRAM_ARGS: readonly string[] = [
  ...TOOLS_OFF.flatMap((feature) => ['-c', `features.${feature}=false`]),
  '-c',
  'notify=[]'
]

/** Ensures every `codex app-server` invocation disables plugins, remote plugins and `notify` right
 *  before the `app-server` subcommand, regardless of caller or saved user arguments. */
export function withCodexHelperProgramArgs(args: readonly string[]): string[] {
  const idx = args.lastIndexOf('app-server')
  const head = idx === -1 ? args : args.slice(0, idx)
  const tail = idx === -1 ? [] : args.slice(idx)
  const missing: string[] = []
  for (let i = 0; i < CODEX_HELPER_PROGRAM_ARGS.length; i += 2) {
    const flag = CODEX_HELPER_PROGRAM_ARGS[i]!
    const value = CODEX_HELPER_PROGRAM_ARGS[i + 1]!
    let alreadyPresent = false
    for (let j = 0; j < head.length - 1; j++) {
      if (head[j] === flag && head[j + 1] === value) {
        alreadyPresent = true
        break
      }
    }
    if (!alreadyPresent) {
      missing.push(flag, value)
    }
  }
  return [...head, ...missing, ...tail]
}

/** What stays off: other AIs, plugins and the person's `notify` program, skills and AGENTS.md. Orca
 *  turns its MCP servers off at start. */
export function codexHelperThreadConfig(): Record<string, unknown> {
  return {
    ...Object.fromEntries(TOOLS_OFF.map((feature) => [`features.${feature}`, false])),
    'skills.include_instructions': false,
    project_doc_max_bytes: 0,
    notify: [],
    web_search: 'live',
    ...(process.platform === 'win32' ? { allow_login_shell: false } : {})
  }
}

/** Codex asks the app before every command and every change of a file, in every mode, and the app
 *  answers (`answerCodexAsk`). Its own sandbox would refuse again what the person has just allowed,
 *  and on Windows it does not close a folder to reading. */
export const ASKS_ALWAYS = { approvalPolicy: 'untrusted', approvalsReviewer: 'user' } as const

/** Sent with every message, or Codex would go back to the mode Orca knows. */
export function codexHelperTurn(): {
  approvalPolicy: string
  approvalsReviewer: string
  sandboxPolicy: { type: 'dangerFullAccess' }
} {
  return { ...ASKS_ALWAYS, sandboxPolicy: { type: 'dangerFullAccess' } }
}

/** A Codex too old to isolate ignores the request and still reads the person's instructions. */
export function assertCodexHelperIsolated(opened: unknown): void {
  const reply = opened as {
    instructionSources?: unknown
    thread?: { ephemeral?: unknown }
  } | null
  const sources = reply?.instructionSources
  if (reply?.thread?.ephemeral !== true || !Array.isArray(sources) || sources.length > 0) {
    throw new Error('This Codex cannot open a conversation without your own tools. Update it.')
  }
}

const HISTORY_ENTRIES = 20

/** The conversation so far, shortened, as Codex's `thread/inject_items` takes it. */
export function codexHelperHistory(
  entries: readonly Pick<AgentSessionConversationOutlineEntry, 'preview' | 'reply'>[]
): Record<string, unknown>[] {
  const message = (role: string, type: string, text: string | undefined) =>
    text ? [{ type: 'message', role, content: [{ type, text }] }] : []
  return entries
    .slice(-HISTORY_ENTRIES)
    .flatMap((entry) =>
      entry.reply
        ? [
            ...message('user', 'input_text', entry.preview),
            ...message('assistant', 'output_text', entry.reply)
          ]
        : []
    )
}
