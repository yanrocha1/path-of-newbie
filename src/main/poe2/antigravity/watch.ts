import { ANTIGRAVITY_WENT_AHEAD } from '../../../shared/poe2/antigravity'
import type { AcpSessionEvent } from '../../acp/protocol/acp-session-events'
import type { ToolCallUpdate } from '../../acp/generated/acp-protocol.generated'
import { decideForChat } from '../access/ai-access'
import { isAttachmentOpen } from '../attachments/attachments-door'
import { antigravityAsked, type AntigravityCall } from './asked'

/** A program that asks first may say the call began a moment before it asks. */
export const ASKS_WITHIN_MS = 1_500

/** A call may tell its end twice. */
const REMEMBERS = 2_000

type Seen = {
  call: AntigravityCall
  answer: 'none' | 'asking' | 'allowed' | 'refused' | 'over'
  /** What it was when it was allowed. */
  allowedAs?: string
  timer?: ReturnType<typeof setTimeout>
}

/** Proof that a command ran, whatever the program calls the end of it. */
const ended = (update: ToolCallUpdate): boolean => {
  const out: Record<string, unknown> = Object(update.rawOutput)
  return typeof (out.exitCode ?? out.exit_code) === 'number'
}

/**
 * The second lock. The program is set to ask before every tool and the app answers; if one runs all
 * the same, or runs as something else, the whole answer stops there.
 */
export class AntigravityWatch {
  private readonly seen = new Map<string, Seen>()

  constructor(
    private readonly chat: { sessionId: string; cwd: string },
    private readonly stop: (reason: string) => void
  ) {}

  callOf(id: string): AntigravityCall | undefined {
    return this.seen.get(id)?.call
  }

  asking(id: string, call: AntigravityCall): void {
    this.set(id, { call, answer: 'asking' })
  }

  answered(id: string, call: AntigravityCall, answer: 'allowed' | 'refused'): void {
    this.set(id, { call, answer, allowedAs: this.what(call) })
  }

  note(update: ToolCallUpdate): void {
    const id = update.toolCallId
    const before = this.seen.get(id) ?? { call: {}, answer: 'none' as const }
    if (before.answer === 'over') {
      return
    }
    const call: AntigravityCall = {
      name: update.name ?? before.call.name,
      kind: update.kind ?? before.call.kind,
      rawInput: update.rawInput ?? before.call.rawInput,
      locations: update.locations ?? before.call.locations
    }
    const now: Seen = { ...before, call }
    this.seen.set(id, now)
    const ran = update.status === 'completed' || ended(update)
    if (now.answer === 'none' || now.answer === 'asking') {
      if (ran && !this.passesAlone(call)) {
        this.stopFor(call)
      } else if (now.answer === 'none' && update.status === 'in_progress') {
        this.waitForAsking(id, now)
      }
    } else if (now.answer === 'refused') {
      if (ended(update)) {
        this.stopFor(call)
      }
    } else if (now.answer === 'allowed' && ran && this.isAnother(now) && !this.passesAlone(call)) {
      this.stopFor(call)
    }
    if (ran || update.status === 'failed') {
      this.set(id, { call: {}, answer: 'over' })
      this.forgetOldest()
    }
  }

  end(): void {
    this.seen.forEach(({ timer }) => clearTimeout(timer))
    this.seen.clear()
  }

  private forgetOldest(): void {
    for (const [id, { answer }] of this.seen) {
      if (this.seen.size <= REMEMBERS) {
        return
      }
      if (answer === 'over') {
        this.seen.delete(id)
      }
    }
  }

  private set(id: string, next: Seen): void {
    clearTimeout(this.seen.get(id)?.timer)
    this.seen.set(id, next)
  }

  private waitForAsking(id: string, seen: Seen): void {
    if (seen.timer) {
      return
    }
    seen.timer = setTimeout(() => {
      const now = this.seen.get(id)
      if (now?.answer === 'none' && !this.passesAlone(now.call)) {
        this.stopFor(now.call)
      }
    }, ASKS_WITHIN_MS)
    seen.timer.unref?.()
  }

  /** What the app's rule allows with no question may also run with none. */
  private passesAlone(call: AntigravityCall): boolean {
    const { sessionId, cwd } = this.chat
    const asked = antigravityAsked(call, cwd)
    if (asked.is !== 'asked') {
      return asked.is !== 'unknown'
    }
    const { request } = asked
    return (
      (request.kind === 'read' &&
        request.paths.length > 0 &&
        request.paths.every((path) => isAttachmentOpen(sessionId, path))) ||
      decideForChat(sessionId, request).does === 'allow'
    )
  }

  private what(call: AntigravityCall): string | undefined {
    const asked = antigravityAsked(call, this.chat.cwd)
    if (asked.is !== 'asked') {
      return undefined
    }
    const { request } = asked
    return request.kind === 'run'
      ? request.command.trim()
      : 'paths' in request
        ? request.paths.toSorted().join('\n')
        : request.kind === 'web'
          ? request.url
          : undefined
  }

  private isAnother({ call, allowedAs }: Seen): boolean {
    const now = this.what(call)
    return allowedAs !== undefined && now !== undefined && now !== allowedAs
  }

  private stopFor(call: AntigravityCall): void {
    console.warn(
      `[poe2] Antigravity went ahead without the app's answer: ${call.name ?? 'no name'} (${call.kind ?? 'no kind'})`
    )
    this.stop(ANTIGRAVITY_WENT_AHEAD)
  }
}

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

/** A call of a tool, also one told in a shape this app does not know: that one counts by what can be
 *  read of it. */
function toolUpdate(event: AcpSessionEvent): ToolCallUpdate | null {
  if (event.kind === 'known') {
    const { update, _meta } = event.notification
    const isTool =
      update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update'
    return isTool && Object(_meta).isReplay !== true ? update : null
  }
  const { update } = event.raw
  if (!update.sessionUpdate.startsWith('tool_call')) {
    return null
  }
  return {
    toolCallId: text(update.toolCallId) ?? 'unnamed',
    name: text(update.name),
    kind: text(update.kind),
    status: text(update.status),
    rawInput: update.rawInput,
    rawOutput: update.rawOutput
  }
}

type Connection = { subscribe: (listener: (event: AcpSessionEvent) => void) => unknown }
type Chat = { watch: AntigravityWatch; isAnswering: () => boolean; hasEnded: () => boolean }
const chats = new Map<object, Chat>()

function forgetEnded(): void {
  for (const [connection, chat] of chats) {
    if (chat.hasEnded()) {
      chat.watch.end()
      chats.delete(connection)
    }
  }
}

export const watchOf = (connection: object): AntigravityWatch | undefined =>
  chats.get(connection)?.watch

/** One answer of this account at a time; a program that opens would also touch the one going on. */
export function isAntigravityAnswering(besides?: object): boolean {
  forgetEnded()
  return [...chats].some(([connection, chat]) => connection !== besides && chat.isAnswering())
}

export function watchAntigravity(
  connection: Connection,
  chat: {
    agent: string
    sessionId: string
    cwd: string
    isAnswering: () => boolean
    hasEnded: () => boolean
    /** Not what an earlier conversation tells again as it opens. */
    isLive: () => boolean
    stop: (reason: string) => void
  }
): void {
  if (chat.agent !== 'antigravity') {
    return
  }
  forgetEnded()
  const watch = new AntigravityWatch(chat, chat.stop)
  chats.set(connection, { watch, isAnswering: chat.isAnswering, hasEnded: chat.hasEnded })
  connection.subscribe((event) => {
    const update = toolUpdate(event)
    if (update && chat.isLive()) {
      watch.note(update)
    }
  })
}
