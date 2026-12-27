import { describe, expect, it } from 'vitest'
import { StructuredAgentSessionCreateRefusalError } from '@/lib/agent-session/launch/structured-agent-session-launch-errors'
import { PROGRAM_TOO_OLD_REASON } from '../../../../shared/poe2/program-refusal'
import { whyProgramRefused } from './program-refused'

describe('whyProgramRefused', () => {
  it('reads the refusal that names the old program', () => {
    const error = new StructuredAgentSessionCreateRefusalError(
      'refused',
      'structured_agent_session_unsupported',
      {
        code: 'structured_agent_session_unsupported',
        details: {
          agentInstallation: {
            agent: 'codex',
            installedVersion: '0.100.0',
            minimumVersion: '0.150.0'
          }
        }
      }
    )
    expect(whyProgramRefused(error)).toBe('outdated')
  })

  it('calls the program old only when the host says so, and not when it cannot start here', () => {
    const refused = (hostReason: string): Error =>
      new StructuredAgentSessionCreateRefusalError(
        'structured_agent_session_unsupported',
        'structured_agent_session_unsupported',
        undefined,
        hostReason
      )
    expect(whyProgramRefused(refused(PROGRAM_TOO_OLD_REASON))).toBe('outdated')
    expect(whyProgramRefused(refused('agent'))).toBe('wontStart')
    expect(whyProgramRefused(refused('workspace-access'))).toBeNull()
  })

  it('reads our own locks, and leaves every other failure alone', () => {
    const said = (words: string) => whyProgramRefused(new Error(words))
    expect(said('This Codex cannot open a conversation without your own tools. Update it.')).toBe(
      'outdated'
    )
    expect(said('OpenCode version "3.0.0" is not recognized, so')).toBe('tooNew')
    expect(said('OpenCode version "0.9.0" is not recognized, so')).toBe('outdated')
    expect(said('OpenCode version "unknown" is not recognized, so')).toBe('wontStart')
    expect(said('spawn EBUSY')).toBeNull()
  })
})
