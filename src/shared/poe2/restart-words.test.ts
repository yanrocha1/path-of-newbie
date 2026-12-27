import { expect, it } from 'vitest'
import {
  AGENT_SESSION_RESTART_CONTINUATION_NOTE,
  AGENT_SESSION_RESTART_CONTINUATION_REFUSED_NOTE,
  AGENT_SESSION_RESTART_CONTINUATION_UNCONFIRMED_NOTE,
  AGENT_SESSION_RESTART_NOT_CONNECTED_NOTE,
  restartContinuationMessage
} from '../agent-session/lifecycle/stopping/agent-session-restart-continuation'
import { restartWords } from './restart-words'

it('knows every message Orca writes to the AI in the place of the person', () => {
  for (const activity of [undefined, {}, { claudeQuestionInterrupted: true }]) {
    const message = restartContinuationMessage({ activity } as never)
    expect(restartWords('user', message)).toBe('asked')
    expect(restartWords('user', `\n${message}\n`)).toBe('asked')
  }
})

it('knows its notes', () => {
  expect(restartWords('system', AGENT_SESSION_RESTART_CONTINUATION_NOTE)).toBe('told')
  expect(restartWords('system', AGENT_SESSION_RESTART_CONTINUATION_REFUSED_NOTE)).toBe('refused')
  expect(restartWords('system', AGENT_SESSION_RESTART_NOT_CONNECTED_NOTE)).toBe('refused')
  expect(restartWords('system', AGENT_SESSION_RESTART_CONTINUATION_UNCONFIRMED_NOTE)).toBe(
    'unconfirmed'
  )
})

it('leaves alone what the person wrote', () => {
  expect(restartWords('user', 'Orca restarted?')).toBeNull()
  expect(restartWords('user', AGENT_SESSION_RESTART_CONTINUATION_NOTE)).toBeNull()
  expect(restartWords('system', 'Continue')).toBeNull()
})
