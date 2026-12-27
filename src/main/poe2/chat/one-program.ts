import { isFloatingWorkspaceId } from '../../../shared/workspace/identity/floating-workspace-worktree'
import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { StructuredAgentSessionRuntimeDeps } from '../../runtime/agent-session/installation/structured-agent-session-runtime-contract'

/** How long a conversation sits idle before its AI's program is closed, and how often that is
 *  looked at. Shorter than Orca's own: this app runs beside a game that needs the memory. */
const IDLE_MS = 10 * 60_000
const LOOK_EVERY_MS = 60_000

export function appIdleSweep(onTick: ((now: number) => Promise<void> | void) | undefined) {
  return { idleMs: () => IDLE_MS, intervalMs: LOOK_EVERY_MS, onTick }
}

/** Closes a conversation's program and keeps the conversation. The host itself refuses while it is
 *  answering, waits for the person or has a message to send. */
type Release = (sessionId: string) => Promise<void> | undefined

type HostDeps = Required<
  Pick<StructuredAgentSessionRuntimeDeps, 'resolveSessionInstructions' | 'turnContext'>
>

/** The conversation the person writes in, and one that still answers. */
const MOST_PROGRAMS = 2
/** How long a third one waits for a place before it gives up. */
const LONGEST_WAIT_MS = 2 * 60_000
/** What is handed over this soon after its conversation answered came from its queue. */
const FROM_QUEUE_MS = 3000

type Machine = {
  release: Release
  isOpen: (sessionId: string) => boolean
  wait: () => Promise<void>
  now: () => number
}

const MACHINE: Machine = {
  // The window may still count the conversation just left as open, and that does not hold it.
  release: (sessionId) => getStructuredAgentSessionHost()?.releaseIdleSession(sessionId, true),
  isOpen: (sessionId) => getStructuredAgentSessionHost()?.agentRunning(sessionId) === true,
  wait: () => new Promise((resolve) => setTimeout(resolve, 500)),
  now: Date.now
}

/**
 * Only the conversation the person last wrote in keeps its AI's program running: each program holds
 * hundreds of megabytes. One that is still answering, or has messages waiting in its queue, is
 * closed when it is done. Never more than two at once.
 */
export function withOneProgram<T extends HostDeps>(deps: T, machine: Partial<Machine> = {}): T {
  const { resolveSessionInstructions, turnContext } = deps
  const { release, isOpen, wait, now } = { ...MACHINE, ...machine }
  const started = new Set<string>()
  const waiting = new Set<string>()
  const answeredAt = new Map<string, number>()
  /** Reopened by their own queue, whose message is still on its way. */
  const reopened = new Set<string>()
  let current: string | null = null
  const close = async (sessionId: string): Promise<void> => {
    try {
      await release(sessionId)
    } catch (error) {
      console.warn("[poe2] a conversation's program could not be closed", sessionId, error)
    }
  }
  const closeOthers = (sessionId: string): Promise<unknown> =>
    Promise.all([...started].filter((other) => other !== sessionId).map(close))
  const moveTo = (sessionId: string): void => {
    current = sessionId
    void closeOthers(sessionId)
  }
  /** Its queue goes on by itself after the person left, and that does not bring them back. */
  const isFromQueue = (sessionId: string): boolean =>
    current !== null &&
    sessionId !== current &&
    now() - (answeredAt.get(sessionId) ?? -Infinity) < FROM_QUEUE_MS
  const isFull = (sessionId: string): boolean =>
    [...started].filter((other) => other !== sessionId && !waiting.has(other) && isOpen(other))
      .length >= MOST_PROGRAMS
  const placeFor = async (sessionId: string): Promise<void> => {
    if (!isFull(sessionId)) {
      return
    }
    waiting.add(sessionId)
    try {
      const since = now()
      let closing: Promise<unknown> | null = null
      while (isFull(sessionId)) {
        if (now() - since >= LONGEST_WAIT_MS) {
          throw new Error('Two conversations are still answering')
        }
        const mine = (closing ??= closeOthers(sessionId).finally(() => (closing = null)))
        const aMoment = wait()
        // Another that waits here too is let go only after its own start: never wait for that alone.
        await Promise.race([aMoment, mine.then(() => (isFull(sessionId) ? aMoment : undefined))])
      }
    } finally {
      waiting.delete(sessionId)
    }
  }
  return {
    ...deps,
    // Read each time a program is about to start, and only then.
    resolveSessionInstructions: async (record, ...rest) => {
      const { sessionId } = record
      if (isFloatingWorkspaceId(record.location.workspaceId)) {
        started.add(sessionId)
        if (isFromQueue(sessionId)) {
          reopened.add(sessionId)
        } else {
          reopened.delete(sessionId)
          moveTo(sessionId)
        }
        await placeFor(sessionId)
      }
      return resolveSessionInstructions(record, ...rest)
    },
    turnContext: {
      ...turnContext,
      handedOver: (sessionId, message) => {
        turnContext.handedOver?.(sessionId, message)
        const byQueue = reopened.delete(sessionId) || isFromQueue(sessionId)
        if (started.has(sessionId) && sessionId !== current && !byQueue) {
          moveTo(sessionId)
        }
      },
      turnReplied: (sessionId, ...rest) => {
        turnContext.turnReplied?.(sessionId, ...rest)
        answeredAt.set(sessionId, now())
      },
      turnEnded: (sessionId, ...rest) => {
        turnContext.turnEnded?.(sessionId, ...rest)
        if (started.has(sessionId) && sessionId !== current) {
          void close(sessionId)
        }
      }
    }
  }
}
