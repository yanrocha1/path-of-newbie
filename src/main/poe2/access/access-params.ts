import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '../../../shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { isAgentChatPermissionMode } from '../../../shared/agent-launch/permissions/agent-chat-permission-values'
import { aiAccess, chatOfAccess } from './ai-access'
import { assertModelAccess, assertOffered, assertSpeed, type ListedOption } from './model-access'
import { RuleRefusal } from './rule-refusal'

/** A value outside what the option has, wherever it is asked: in a conversation or to begin one. */
const unknown = (why: string): RuleRefusal => new RuleRefusal(why, 'appValueUnknown')
const fixed = (why: string): RuleRefusal => new RuleRefusal(why, 'appSettingFixed')

/** Every level some AI of the app has. Which of them a model takes is for its own program to say. */
const EFFORTS: ReadonlySet<unknown> = new Set([
  'default',
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
  'ultra',
  'persistent',
  'ultracode'
])

function assertMode(mode: unknown): void {
  if (!isAgentChatPermissionMode(mode)) {
    throw unknown('unknown access mode')
  }
  if (mode === 'full-access' && aiAccess()?.state().fullAccessTold !== true) {
    throw new RuleRefusal('full access needs its warning read first', 'appFullAccessUntold')
  }
}

/** Every mode named anywhere in a request, whatever its shape. */
function modesIn(value: unknown, depth = 0): unknown[] {
  if (value === null || typeof value !== 'object' || depth > 8) {
    return []
  }
  return Object.entries(value).flatMap(([key, inner]) =>
    key === AGENT_CHAT_PERMISSION_MODE_OPTION_ID && inner !== undefined
      ? [inner]
      : modesIn(inner, depth + 1)
  )
}

type Fields = Readonly<Record<string, unknown>>
const fieldsOf = (value: unknown): Fields => Object(value)

function assertPicks(picks: Fields, agent: unknown, current?: string): void {
  if (picks.model !== undefined) {
    assertModelAccess(agent, picks.model, current)
  }
  if (picks.serviceTier !== undefined) {
    assertSpeed(agent, picks.serviceTier)
  }
  if (picks.effort !== undefined && !EFFORTS.has(picks.effort)) {
    throw unknown('unknown effort')
  }
  if (picks.fastMode !== undefined && picks.fastMode !== 'true' && picks.fastMode !== 'false') {
    throw unknown('fast mode is only on or off')
  }
}

const sessionOf = (params: Fields): string => String(fieldsOf(params.envelope).sessionId)

const SET_IN_CHAT: ReadonlySet<unknown> = new Set(['model', 'effort', 'fastMode', 'serviceTier'])
const isListed = (key: unknown): key is ListedOption => key === 'model' || key === 'serviceTier'

/** The window may change a conversation's mode, model, effort and speed, and nothing else of the
 *  AI's own options. It never reaches full access without the person having read what it means, nor
 *  another AI or whoever pays for another model. */
export function assertAccessParams(method: string, params: unknown): void {
  const asked = fieldsOf(params)
  if (method === 'agentSession.setOption') {
    const { key, value } = asked
    if (key === AGENT_CHAT_PERMISSION_MODE_OPTION_ID) {
      assertMode(value)
    } else if (typeof key === 'string' && SET_IN_CHAT.has(key) && typeof value === 'string') {
      const chat = chatOfAccess(sessionOf(asked))
      assertPicks({ [key]: value }, chat?.provider, chat?.options?.model)
    } else {
      throw fixed('this option may not be set in a conversation')
    }
  }
  if (method === 'agentSession.create') {
    assertPicks(fieldsOf(asked.options), asked.agent)
    assertPicks(fieldsOf(fieldsOf(asked.firstMessage).selection), asked.agent)
  }
  if (method === 'agentSession.send') {
    const chat = chatOfAccess(sessionOf(asked))
    const target = fieldsOf(asked.targetSelection)
    if (target.agent !== undefined && target.agent !== chat?.provider) {
      throw new RuleRefusal('a conversation stays with its AI', 'appAiFixed')
    }
    for (const picks of [asked.options, asked.selection, target.options]) {
      assertPicks(fieldsOf(picks), chat?.provider, chat?.options?.model)
    }
  }
  modesIn(params).forEach(assertMode)
}

const lastOf = new Map<string, Promise<void>>()
/** How to give up each message that still waits, for when the person presses Stop. */
const waiting = new Map<string, Set<() => void>>()

/** Stop with nothing named stops the conversation. With a scope or a question it is something else. */
const isStop = (method: string, asked: Fields): boolean =>
  method === 'agentSession.cancel' && asked.scope === undefined && asked.prompt === undefined

async function unlessStopped(sessionId: string, wait: Promise<void>): Promise<void> {
  const messages = waiting.get(sessionId) ?? new Set()
  waiting.set(sessionId, messages)
  let giveUp = (): void => {}
  const stopped = new Promise<never>((_resolve, reject) => {
    giveUp = () => reject(new RuleRefusal('stopped before it left', 'appStoppedFirst'))
  })
  messages.add(giveUp)
  try {
    await Promise.race([wait, stopped])
  } finally {
    messages.delete(giveUp)
    if (messages.size === 0 && waiting.get(sessionId) === messages) {
      waiting.delete(sessionId)
    }
  }
}

/** The speeds a message brings that its conversation does not have yet. */
function newSpeedsOf(asked: Fields, sessionId: string): string[] {
  const has = chatOfAccess(sessionId)?.options?.serviceTier
  const picks = [asked.options, asked.selection, fieldsOf(asked.targetSelection).options]
  const speeds = picks.map((each) => fieldsOf(each).serviceTier)
  return [...new Set(speeds)].filter(
    (speed): speed is string => typeof speed === 'string' && speed !== has
  )
}

/** The part of the check that reads the conversation's list. What the person asks of a conversation
 *  goes on in the order asked, so a message never leaves before the model picked for it. */
export async function settleAccessParams(method: string, params: unknown): Promise<void> {
  const asked = fieldsOf(params)
  const sessionId = sessionOf(asked)
  if (isStop(method, asked)) {
    waiting.get(sessionId)?.forEach((giveUp) => giveUp())
    return
  }
  const isMessage = method === 'agentSession.send'
  if (!isMessage && method !== 'agentSession.setOption') {
    return
  }
  const before = lastOf.get(sessionId)
  const { key, value } = asked
  // Each list is read from now, so the waits never add up.
  const checks = isMessage
    ? newSpeedsOf(asked, sessionId).map((speed) => assertOffered(sessionId, 'serviceTier', speed))
    : isListed(key)
      ? [assertOffered(sessionId, key, String(value))]
      : []
  if (checks.length === 0) {
    return before && (isMessage ? unlessStopped(sessionId, before) : before)
  }
  const check = Promise.all(checks).then(() => {})
  const inOrder = Promise.allSettled([check, before]).then(() => check)
  const mine = isMessage ? unlessStopped(sessionId, inOrder) : inOrder
  // A message given up leaves the line, and what came before it stays.
  const settled = Promise.allSettled([mine, before]).then(() => {
    if (lastOf.get(sessionId) === settled) {
      lastOf.delete(sessionId)
    }
  })
  lastOf.set(sessionId, settled)
  return mine
}
