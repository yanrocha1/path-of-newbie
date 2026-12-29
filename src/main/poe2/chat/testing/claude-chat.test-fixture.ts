import { setTimeout as delay } from 'node:timers/promises'
import { activeProviderContext } from '../../../../shared/agent-session/conversation-context/agent-session-provider-context'
import type { AgentSessionSubscribeEvent } from '../../../../shared/agent-session/agent-session-wire'
import { ClaudeStructuredSessionAdapter } from '../../../claude/structured/claude-structured-session-adapter'
import { CLAUDE_STRUCTURED_BASE_OPTIONS } from '../../../claude/structured/launch/claude-structured-launch-resolution'
import { readTestJournalSnapshot } from '../../../native-chat/agent-session-journal/journal-observation.test-support'
import {
  HOST_TEST_NOW,
  HOST_TEST_SESSION as SESSION,
  HOST_TEST_THREAD as THREAD
} from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createQueuedMessageTestRig,
  type QueuedMessageTestRig
} from '../../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { createStructuredAgentSessionLogger } from '../../../native-chat/agent-session-wire/host/structured-agent-session-logger'
import { createStructuredAgentSessionLifecycleDelivery } from '../../../runtime/agent-session/lifecycle/structured-agent-session-lifecycle-delivery'
import { structuredClaudeLifecycleEvent } from '../../../runtime/agent-session/installation/structured-claude-runtime-adapter'
import {
  pretendClaude,
  type PretendClaudeLikes,
  type PretendClaudeModels
} from './pretend-claude.test-fixture'

/** The same draws for the same seed. */
export function likes(seed: number): PretendClaudeLikes {
  let state = seed * 2_654_435_761
  const draw = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
  return { some: (most) => draw() * most, chance: (of) => draw() * of < 1 }
}

/** A conversation with Claude on the app's own host and adapter; only Claude's program is pretended.
 *  `plan` is what the app reads before a message goes. */
export async function claudeChat(
  drawn: PretendClaudeLikes,
  plan: () => Promise<null>,
  models?: PretendClaudeModels
) {
  let rig: QueuedMessageTestRig | undefined
  const began = Date.now()
  const answered: string[] = []
  const programs: ReturnType<typeof pretendClaude>[] = []
  const lifecycle = createStructuredAgentSessionLifecycleDelivery({
    handle: (event) => rig?.host.handleAdapterEvent(event),
    logger: createStructuredAgentSessionLogger(),
    drainObservedExits: async () => {}
  })
  const adapter = new ClaudeStructuredSessionAdapter({
    resolveLaunch: async ({ identity }) => {
      const saved = rig?.store.getRecord(identity.sessionId)
      const head = saved ? activeProviderContext(saved).head?.handle : undefined
      return {
        pathToClaudeCodeExecutable: '/usr/local/bin/claude',
        options: { ...CLAUDE_STRUCTURED_BASE_OPTIONS, sessionId: THREAD },
        cwd: '/private-fixture/workspace',
        claudeConfigDir: '/private-fixture/claude',
        providerSessionId: THREAD,
        resumeLeafUuid: null,
        resumesTranscript: false,
        cliFlag: async () => 'supported' as const,
        continuesChain: head?.nativeId === THREAD
      }
    },
    mintAcquisitionGeneration: () => `start-${programs.length}`,
    onDispatchSettledLate: (settlement) => {
      void rig?.host.settleLateDispatch(settlement).catch(() => {})
    },
    onEvent: (event) => {
      const told = structuredClaudeLifecycleEvent(event)
      if (told) {
        lifecycle.deliver(told)
      }
    },
    openConnection: async (launch, handlers) => {
      await delay(drawn.some(4))
      const program = pretendClaude(
        THREAD,
        handlers ?? {},
        drawn,
        answered,
        models,
        launch.options.model
      )
      programs.push(program)
      return program.connection
    }
  })
  rig = await createQueuedMessageTestRig({
    agent: 'claude',
    now: () => HOST_TEST_NOW + Date.now() - began,
    hostDeps: {
      adapter,
      turnContext: {
        plan,
        mentions: async () => {
          await delay(drawn.some(3))
          return null
        }
      }
    }
  })
  const window = await openWindow(rig)
  return {
    at: rig,
    answered,
    crash: () => programs.at(-1)?.crash(),
    /** What is left with no end after a while; empty when nothing is. */
    ends: async (most: number): Promise<string[]> => {
      const until = Date.now() + most
      for (;;) {
        const left = [...(await unfinished(rig)), ...window.behind()]
        if (left.length === 0 || Date.now() > until) {
          return left
        }
        await delay(5)
      }
    }
  }
}

/** What the person sees that is not an end: thinking, a message on its way, a queue that waits. */
async function unfinished(from: QueuedMessageTestRig): Promise<string[]> {
  const page = await from.host.history({ sessionId: SESSION, direction: 'tail' }).catch(() => null)
  if (!page?.ok) {
    return ['unread']
  }
  const { queuedMessages, queuePause: paused } = page.page
  const seen = await readTestJournalSnapshot(from.journal())
  return [
    ...seen.items.flatMap(({ body }) =>
      (body.kind === 'turn' || body.kind === 'tool-call') && body.state === 'running'
        ? [body.kind]
        : []
    ),
    ...seen.submissions.flatMap((one) =>
      one.dispatchState === 'pending' ? [`sent ${one.clientMessageId} ${one.dispatchState}`] : []
    ),
    ...(paused
      ? []
      : (queuedMessages ?? [])
          .filter(({ state }) => state !== 'returned')
          .map(({ messageId, state }) => `queued ${messageId} ${state}`))
  ]
}

/** What the window was told, by the same rule its own reader keeps. */
async function openWindow(at: QueuedMessageTestRig) {
  const held = { sequence: -1, working: undefined as boolean | undefined, ended: 0 }
  const hears = (event: AgentSessionSubscribeEvent): void => {
    if (event.type === 'snapshot' || event.type === 'reset') {
      held.sequence = (event.page.liveCursor ?? event.page.window.nextCursor).sequence
      held.working = event.page.working
    } else if (event.type === 'batch') {
      const { cursor, items, removedItemIds, submissions } = event.batch
      held.sequence = cursor.sequence
      if (
        event.working !== undefined ||
        items.length + removedItemIds.length + submissions.length > 0
      ) {
        held.working = event.working
      }
    } else if (event.type === 'end') {
      held.ended++
    }
  }
  await at.host.subscribe({
    sessionId: SESSION,
    id: 'window',
    readsCurrentRequests: true,
    boundedFrames: true,
    emit: hears
  })
  return {
    behind: () => {
      const now = at.journal().cursor().sequence
      return [
        ...(held.ended ? [`window ended ${held.ended}`] : []),
        ...(held.sequence === now ? [] : [`window at ${held.sequence} of ${now}`]),
        ...(held.working ? ['window thinks it works'] : [])
      ]
    }
  }
}
