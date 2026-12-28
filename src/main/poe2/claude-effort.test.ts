import { expect, it } from 'vitest'
import { structuredAgentSessionSeedCatalog } from '../../shared/agent-session/options/model-catalog/structured-agent-session-seed-catalog'
import {
  applyStructuredAgentSessionModelCatalog,
  applyStructuredAgentSessionOptions
} from '../../shared/agent-session/options/structured-agent-session-options'
import { structuredAgentSessionFirstFrameOptionState } from '../../shared/agent-session/options/view/structured-agent-session-first-frame'
import { structuredAgentSessionShownSnapshot } from '../../shared/agent-session/options/view/structured-agent-session-option-view'
import { CLAUDE_STRUCTURED_AGENT } from '../claude/structured/claude-structured-agent-definition'
import type { ClaudeSession } from '../claude/structured/claude-structured-session-state'
import {
  claudeStructuredSessionOptionsFrom,
  observeClaudeSettingsEffort
} from '../claude/structured/launch/claude-structured-session-options'
import { hostTestCatalogReadOperation } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { optionRefreshHost } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-option-refresh.test-fixture'

const MODEL = 'claude-opus-5-6'

/** A chat running on a Claude that never gave its list. */
function openChat(saved: Record<string, string>, held = saved) {
  const host = optionRefreshHost({
    provider: 'claude',
    options: saved,
    definition: CLAUDE_STRUCTURED_AGENT
  })
  host.modelCatalog = {
    captureRead: hostTestCatalogReadOperation,
    read: async () => ({ origin: 'unknown' })
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the option fields are read here.
  const session = {
    options: new Map(Object.entries(held)),
    reportedOptions: { model: MODEL },
    confirmedOptions: new Set(),
    reportedModelMutation: 0,
    optionMutationSequence: 0
  } as unknown as ClaudeSession
  const seed = structuredAgentSessionSeedCatalog('claude')
  const draw = async () => {
    host.live = claudeStructuredSessionOptionsFrom(session, null)
    const answer = await host.read()
    const state = applyStructuredAgentSessionOptions(
      applyStructuredAgentSessionModelCatalog(
        structuredAgentSessionFirstFrameOptionState('claude', seed, undefined, {
          newLaunch: false
        }),
        seed,
        { origin: 'unknown' },
        { newLaunch: false, coherentCatalog: true }
      ),
      seed,
      answer,
      { newLaunch: false, coherentCatalog: true }
    )
    const snapshot = structuredAgentSessionShownSnapshot(state)
    const pick = (id: string) => {
      const option = snapshot.find((entry) => entry.id === id)
      return option?.kind.type === 'select'
        ? {
            settable: option.settable,
            current: option.kind.currentValue,
            choices: option.kind.choices.map((choice) => choice.value)
          }
        : undefined
    }
    return { model: pick('model'), effort: pick('effort'), answer }
  }
  return { session, host, draw }
}

it('offers the family levels to the full name Claude reports in a chat', async () => {
  const { model, effort } = await openChat({ model: MODEL, effort: 'medium' }).draw()
  expect(model).toMatchObject({ current: MODEL, choices: ['fable', MODEL, 'sonnet', 'haiku'] })
  expect(effort).toEqual({
    settable: true,
    current: 'medium',
    choices: ['low', 'medium', 'high', 'xhigh', 'max']
  })
})

it('shows the level Claude runs when it silently refuses the picked one', async () => {
  const chat = openChat({ model: MODEL, effort: 'xhigh' })
  observeClaudeSettingsEffort(chat.session, { applied: { model: MODEL, effort: 'high' } })
  const refused = await chat.draw()
  expect(refused.effort?.current).toBe('high')
  expect(refused.answer.current.acceptedInputSources?.effort).toBeUndefined()
  // A newer pick still waits for the next message and is not the refused one.
  chat.host.record.options.effort = 'low'
  expect((await chat.draw()).effort?.current).toBe('low')
  chat.host.record.options.effort = 'xhigh'
  observeClaudeSettingsEffort(chat.session, { applied: { model: MODEL, effort: 'xhigh' } })
  expect((await chat.draw()).effort?.current).toBe('xhigh')
})
