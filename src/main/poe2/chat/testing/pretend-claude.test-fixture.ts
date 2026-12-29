import { randomUUID } from 'node:crypto'
import type {
  ClaudeStreamJsonConnection,
  ClaudeStreamJsonConnectionHandlers
} from '../../../claude/claude-stream-json-connection'
import { withObservedProviderExit } from '../../../native-chat/agent-session-wire/startup/structured-agent-session-failure-text'

type Asked = { readonly uuid: string; readonly text: string; readonly now: boolean }
export type PretendClaudeLikes = {
  /** Between 0 and `most`. */
  readonly some: (most: number) => number
  readonly chance: (of: number) => boolean
}

/** What the real one says of its models: the list when it opens, and the one each answer runs. */
export type PretendClaudeModels = {
  readonly program?: string
  readonly models: readonly { value: string; resolvedModel: string }[]
  running: string | ((asked: string | undefined, isFast: boolean) => string)
}

/** One Claude program that talks in the order the recordings of the real one do: `now` cuts the step
 *  short, what comes during a tool joins the answer, and the rest gets a turn of its own. */
export function pretendClaude(
  sessionId: string,
  handlers: ClaudeStreamJsonConnectionHandlers,
  { some, chance }: PretendClaudeLikes,
  answered: string[],
  told: PretendClaudeModels = { models: [], running: 'claude-pretend' },
  launchedWith?: string
) {
  const program = told.program ? { claude_code_version: told.program } : {}
  const root = { session_id: sessionId, parent_tool_use_id: null }
  const waiting: Asked[] = []
  const exited = Promise.withResolvers<Error>()
  const exitVerdict: ClaudeStreamJsonConnection['exitVerdict'] = { root: 'live', tree: 'live' }
  let ended = false
  let running = false
  let cut: (() => void) | null = null
  let isStopped = false
  let model = launchedWith
  let isFast = false
  const runs = (): string =>
    typeof told.running === 'string' ? told.running : told.running(model, isFast)

  const say = (message: Record<string, unknown>): void => {
    if (!ended) {
      handlers.onMessage?.({ ...root, uuid: randomUUID(), ...message })
    }
  }
  const life = (uuid: string, state: string): void =>
    say({ type: 'command_lifecycle', command_uuid: uuid, state })
  const state = (now: string): void =>
    say({ type: 'system', subtype: 'session_state_changed', state: now })
  const echo = ({ uuid, text }: Asked): void =>
    say({
      type: 'user',
      uuid,
      isReplay: true,
      message: { role: 'user', content: [{ type: 'text', text }] }
    })
  const assistant = (block: Record<string, unknown>): void =>
    say({
      type: 'assistant',
      message: { id: `msg_${randomUUID()}`, type: 'message', role: 'assistant', content: [block] }
    })
  const end = (error: Error, exit?: { expected: boolean }): void => {
    if (!ended) {
      ended = true
      exitVerdict.root = exitVerdict.tree = 'exited'
      cut?.()
      handlers.onExit?.(error, exit)
      exited.resolve(error)
    }
  }

  /** False when the step was cut short. */
  const step = (ms: number): Promise<boolean> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        cut = null
        resolve(true)
      }, ms)
      cut = () => {
        clearTimeout(timer)
        cut = null
        resolve(false)
      }
    })

  async function answer(asked: Asked): Promise<void> {
    const mine = [asked]
    const isCut = (): void => {
      say({
        type: 'result',
        subtype: 'error_during_execution',
        is_error: true,
        num_turns: 1,
        errors: ['[ede_diagnostic] cut short'],
        terminal_reason: isStopped ? 'aborted_tools' : 'aborted_streaming',
        result: ''
      })
      mine.forEach(({ uuid }) => life(uuid, 'cancelled'))
    }
    life(asked.uuid, 'started')
    say({ type: 'system', subtype: 'init', model: runs(), tools: [], ...program })
    // A `now` that comes before the message was even read still cuts it.
    if (!(await step(some(4)))) {
      return isCut()
    }
    echo(asked)
    while (chance(3)) {
      const id = `toolu_${randomUUID()}`
      assistant({ type: 'tool_use', id, name: 'WebSearch', input: { query: 'x' } })
      if (!(await step(some(6)))) {
        return isCut()
      }
      say({
        type: 'user',
        message: {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }]
        }
      })
      for (const joined of waiting.splice(0)) {
        echo(joined)
        life(joined.uuid, 'started')
        mine.push(joined)
      }
    }
    if (!(await step(some(5)))) {
      return isCut()
    }
    assistant({ type: 'text', text: `to ${mine.map(({ text }) => text).join('+')}` })
    if (!(await step(some(2)))) {
      return isCut()
    }
    answered.push(...mine.map(({ text }) => text))
    mine.slice(1).forEach(({ uuid }) => life(uuid, 'completed'))
    say({
      type: 'result',
      subtype: 'success',
      is_error: false,
      num_turns: 1,
      terminal_reason: 'completed',
      result: 'done'
    })
    life(asked.uuid, 'completed')
  }

  async function goOn(): Promise<void> {
    if (running) {
      return
    }
    running = true
    state('running')
    for (let next = waiting.shift(); next && !ended; next = waiting.shift()) {
      isStopped = false
      await answer(next)
    }
    running = false
    state('idle')
  }

  const connection: ClaudeStreamJsonConnection = {
    pid: 4242,
    spawned: Promise.resolve(),
    get closed() {
      return ended
    },
    exitVerdict,
    exited: exited.promise,
    send: async (message, beforeDispatch) => {
      await beforeDispatch?.()
      if (ended) {
        throw new Error('closed')
      }
      const { content } = message.message as { content: { type: string; text?: string }[] }
      const asked = {
        uuid: String(message.uuid),
        text:
          content
            .findLast(({ type }) => type === 'text')
            ?.text?.split(/\s/)
            .at(-1) ?? '',
        now: message.priority === 'now'
      }
      life(asked.uuid, 'queued')
      waiting.push(asked)
      if (asked.now) {
        cut?.()
      }
      setTimeout(() => void goOn(), 0)
    },
    close: async () => {
      end(new Error('closed'), { expected: true })
      return true
    },
    interrupt: async () => {
      isStopped = true
      const dropped = waiting.splice(0).map(({ uuid }) => uuid)
      cut?.()
      return { still_queued: [], cancelled: dropped } as never
    },
    cancelAsyncMessage: async () => false,
    setModel: async (asked) => {
      model = asked
    },
    setPermissionMode: async () => {},
    applyFlagSettings: async ({ fastMode }) => {
      isFast = fastMode ?? isFast
    },
    stopTask: async () => {},
    backgroundTask: async () => false,
    supportedModels: async () => [],
    mcpServerStatus: async () => [],
    initializationResult: async () => ({
      commands: [],
      output_style: 'default',
      available_output_styles: ['default'],
      models: [...told.models],
      account: { tokenSource: 'x' },
      ...program
    }),
    getSettings: async () => ({}),
    getContextUsage: () => Promise.reject(new Error('not asked')),
    renameSession: async () => {}
  }
  return {
    connection,
    crash: (): void => {
      const error = withObservedProviderExit(new Error('Claude Code process exited with code 1'))
      if (!ended) {
        handlers.onFault?.(error)
        end(error)
      }
    }
  }
}
