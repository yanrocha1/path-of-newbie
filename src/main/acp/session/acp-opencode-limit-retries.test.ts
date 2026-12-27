import { afterEach, describe, expect, it } from 'vitest'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { tick } from '../process/testing/acp-scripted-agent.test-support'
import {
  acquireScriptedAcpRun,
  removeScriptedAcpRunFolders
} from './testing/acp-scripted-run.test-fixture'

afterEach(removeScriptedAcpRunFolders)

const limit = { type: 'provider.rate-limit', message: 'Too many requests', status: 429 }
const soon = (): string => new Date(Date.now() + 3_000).toISOString()

/** One question to a scripted OpenCode 2.x that reports these retries and then waits. */
async function ask(retries: unknown[]) {
  const run = await acquireScriptedAcpRun({
    toolFree: false,
    spec: acpLaunchSpecFor('opencode')!
  })
  const { agent, session } = run
  let cancelled = 0
  agent.on('session/prompt', (frame) => {
    agent.on('session/cancel', () => {
      cancelled += 1
      agent.reply(frame, { stopReason: 'cancelled' })
    })
    for (const value of retries) {
      agent.notify('session/update', {
        sessionId: 'agent-1',
        update: { sessionUpdate: 'session_info_update', _meta: { 'opencode/retry': value } }
      })
    }
  })
  session.turns!.dispatch(
    { clientMessageId: 'q1', prompt: [{ type: 'text', text: 'Oi' }], requestedAt: 1 },
    'cancel'
  )
  for (let i = 0; i < 8; i++) {
    await tick()
  }
  return { cancelled: () => cancelled, written: JSON.stringify(run.steps), session }
}

describe('OpenCode trying again at a limit', () => {
  it('ends the question at the third refusal, once, as a usage limit and not as a stop', async () => {
    const { cancelled, written, session } = await ask([
      { attempt: 2, nextRetryAt: soon(), error: limit },
      null,
      { attempt: 3, nextRetryAt: soon(), error: limit },
      { attempt: 4, nextRetryAt: soon(), error: limit }
    ])
    expect(cancelled()).toBe(1)
    expect(written).toContain('usageLimitReached')
    expect(written).toContain('"outcome":"failure"')
    expect(written).not.toContain('"outcome":"cancellation"')
    expect(session.turns!.running).toBe(false)
  })

  it('does not wait for a retry that is far away', async () => {
    const nextRetryAt = new Date(Date.now() + 60_000).toISOString()
    const { cancelled } = await ask([{ attempt: 2, nextRetryAt, error: limit }])
    expect(cancelled()).toBe(1)
  })

  it('lets it go on after one refusal, and after failures that are no limit', async () => {
    const other = { type: 'provider.internal', message: 'Overloaded', status: 503 }
    const { cancelled, written } = await ask([
      { attempt: 2, nextRetryAt: soon(), error: limit },
      null,
      { attempt: 3, nextRetryAt: soon(), error: other }
    ])
    expect(cancelled()).toBe(0)
    expect(written).not.toContain('usageLimitReached')
  })
})
