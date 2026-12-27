import { afterEach, describe, expect, it } from 'vitest'
import { agentJournalSubmissionKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import { AGENT_JOURNAL_THREAD_SCOPE } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  AGENT_CHAT_PERMISSION_MODE_OPTION_ID,
  type AgentChatPermissionChoice
} from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode'
import { readAgentPermissionNextMessageFrame } from '../../../../shared/native-chat/transcript/notices/agent-permission-next-message-notice'
import { AgentSessionJournal } from '../../agent-session-journal/journal-store'
import {
  createQueuedMessageTestRig,
  QUEUED_RIG_CALLER,
  type QueuedMessageTestRig
} from '../host/testing/structured-agent-session-queued-message-rig.test-fixture'
import {
  HOST_TEST_NOW as NOW,
  HOST_TEST_SESSION as SESSION,
  HOST_TEST_THREAD as THREAD,
  hostTestOperationId
} from '../host/testing/structured-agent-session-host-test-data.test-fixture'

let rig: QueuedMessageTestRig | undefined
afterEach(async () => {
  await rig?.dispose()
  rig = undefined
})

async function pickPermission(current: QueuedMessageTestRig, value: AgentChatPermissionChoice) {
  const fence = current.store.getRecord(SESSION)!.lease.runtimeFence
  const result = await current.host.setOption(QUEUED_RIG_CALLER, {
    envelope: {
      ...current.envelope(
        { key: AGENT_CHAT_PERMISSION_MODE_OPTION_ID, value },
        'agentSession.setOption',
        hostTestOperationId()
      ),
      expectedRuntimeFence: fence
    },
    key: AGENT_CHAT_PERMISSION_MODE_OPTION_ID,
    value
  })
  expect(result).toMatchObject({ ok: true })
}

async function permissionNotices(current: QueuedMessageTestRig) {
  const page = await current.host.history({ sessionId: SESSION, direction: 'tail' })
  if (!page.ok) {
    throw new Error('history refused')
  }
  return page.page.items
    .filter(
      (item) =>
        item.body.kind === 'status' &&
        readAgentPermissionNextMessageFrame(item.body.providerFrame) !== null
    )
    .map((item) => {
      if (item.body.kind !== 'status') {
        throw new Error('unexpected item kind')
      }
      return {
        itemId: item.itemId,
        tone: item.body.tone,
        presentation: item.body.presentation,
        turnScope: item.turnScope,
        notice: readAgentPermissionNextMessageFrame(item.body.providerFrame)
      }
    })
}

const TURN_1_IDENTITY = { provider: 'claude' as const, sessionId: THREAD, uuid: 'turn-1' }

async function startRunningClaudeChat(options?: { initialPermission?: AgentChatPermissionChoice }) {
  const current = await createQueuedMessageTestRig({
    agent: 'claude',
    restartable: true
  })
  rig = current
  if (options?.initialPermission) {
    await pickPermission(current, options.initialPermission)
  }
  const sendId = await current.workingSend()
  await current.settleAccepted(sendId, 'one')
  current.providerEvents().appendItem(
    TURN_1_IDENTITY,
    {
      kind: 'turn',
      turnId: 'turn-1',
      state: 'running',
      userItemId: agentJournalSubmissionKey(sendId)
    },
    { turnScope: AGENT_JOURNAL_THREAD_SCOPE }
  )
  await current.host.flushStreamedEvents(SESSION)
  return current
}

/** Every mode the running AI was asked to take. */
function modesApplied(current: QueuedMessageTestRig): string[] {
  const modes: string[] = []
  current.adapter.applyPermissionMode = async ({ mode }) => {
    modes.push(mode)
  }
  return modes
}

async function expectNothingLoosened(current: QueuedMessageTestRig, modes: readonly string[]) {
  await current.host.collaboratorsForTests().tasks.drainAttaches()
  expect(await permissionNotices(current)).toEqual([])
  expect(modes.filter((mode) => mode !== 'ask')).toEqual([])
}

// poe2: the AI always asks, whatever is picked. No pick is pending, so no "from the next message"
// notice may promise the player a looser mode, and none may reach the running AI.
describe('deferred permission-mode notice during a running reply', () => {
  it('never promises or applies a looser mode picked during a running reply', async () => {
    const current = await startRunningClaudeChat({ initialPermission: 'ask' })
    const modes = modesApplied(current)
    for (const pick of ['full-access', 'accept-edits', 'ask'] as const) {
      await pickPermission(current, pick)
      await expectNothingLoosened(current, modes)
    }
  })

  it('writes no notice when the chat is idle or when provider policy permanently refuses the mode', async () => {
    const current = await startRunningClaudeChat({ initialPermission: 'own' })
    current.adapter.permissionModeRefusedByPolicy = (_id, mode) => mode === 'full-access'
    current.adapter.applyPermissionMode = async ({ mode }) => {
      if (mode === 'full-access') {
        throw new Error(
          'Cannot set permission mode to bypassPermissions because it is disabled by settings'
        )
      }
    }

    await pickPermission(current, 'full-access')
    await current.host.collaboratorsForTests().tasks.drainAttaches()
    expect(await permissionNotices(current)).toEqual([])

    current.adapter.permissionModeRefusedByPolicy = () => false
    const session = current.host.collaboratorsForTests().sessions.get(SESSION)!
    await session.journal.appendItem(
      TURN_1_IDENTITY,
      {
        kind: 'turn',
        turnId: 'turn-1',
        state: 'completed',
        outcome: 'success',
        completedAt: NOW + 1
      },
      { fence: session.child!.fence, turnScope: AGENT_JOURNAL_THREAD_SCOPE }
    )

    await pickPermission(current, 'full-access')
    await current.host.collaboratorsForTests().tasks.drainAttaches()
    expect(await permissionNotices(current)).toEqual([])
  })

  it('stays on Ask across separate turns', async () => {
    const current = await startRunningClaudeChat({ initialPermission: 'ask' })
    const session = current.host.collaboratorsForTests().sessions.get(SESSION)!
    const modes = modesApplied(current)

    await pickPermission(current, 'full-access')
    await expectNothingLoosened(current, modes)

    await session.journal.appendItem(
      TURN_1_IDENTITY,
      {
        kind: 'turn',
        turnId: 'turn-1',
        state: 'completed',
        outcome: 'success',
        completedAt: NOW + 1
      },
      { fence: session.child!.fence, turnScope: AGENT_JOURNAL_THREAD_SCOPE }
    )
    const turn2Identity = { provider: 'claude' as const, sessionId: THREAD, uuid: 'turn-2' }
    current
      .providerEvents()
      .appendItem(
        turn2Identity,
        { kind: 'turn', turnId: 'turn-2', state: 'running', userItemId: 'submission:other' },
        { turnScope: AGENT_JOURNAL_THREAD_SCOPE }
      )
    await current.host.flushStreamedEvents(SESSION)

    await pickPermission(current, 'accept-edits')
    await expectNothingLoosened(current, modes)
  })

  it('stays on Ask when the turn completes right after the pick', async () => {
    const current = await startRunningClaudeChat({ initialPermission: 'ask' })
    const modes = modesApplied(current)
    const session = current.host.collaboratorsForTests().sessions.get(SESSION)!
    await pickPermission(current, 'full-access')
    await session.journal.appendItem(
      TURN_1_IDENTITY,
      {
        kind: 'turn',
        turnId: 'turn-1',
        state: 'completed',
        outcome: 'success',
        completedAt: NOW + 2
      },
      { fence: session.child!.fence, turnScope: AGENT_JOURNAL_THREAD_SCOPE }
    )
    await expectNothingLoosened(current, modes)
  })

  it('stays on Ask after superseded picks and a journal reopen', async () => {
    const current = await startRunningClaudeChat({ initialPermission: 'ask' })
    const modes = modesApplied(current)
    const session = current.host.collaboratorsForTests().sessions.get(SESSION)!
    await pickPermission(current, 'full-access')
    await pickPermission(current, 'accept-edits')
    await expectNothingLoosened(current, modes)

    // Reopen a real journal handle on the same SQLite database (no in-memory WeakMap state).
    const reopened = await AgentSessionJournal.open({
      database: current.host.deps.journalDatabase,
      identity: session.journal.identity,
      keptWriter: true
    })
    const oldJournal = session.journal
    Object.defineProperty(session, 'journal', { value: reopened, configurable: true })
    await oldJournal.close()

    await pickPermission(current, 'full-access')
    await expectNothingLoosened(current, modes)
  })
})
