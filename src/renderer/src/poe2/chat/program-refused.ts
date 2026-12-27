import {
  StructuredAgentSessionCreateError,
  StructuredAgentSessionCreateRefusalError
} from '@/lib/agent-session/launch/structured-agent-session-launch-errors'
import { agentSessionRefusalNamesTooOldCli } from '../../../../shared/agent-session/failures/agent-session-write-failure'
import { PROGRAM_TOO_OLD_REASON } from '../../../../shared/poe2/program-refusal'

/** Each has its own way out: update the program, update this app, or start it again. */
export type ProgramRefusal = 'outdated' | 'tooNew' | 'wontStart'

/** The newest OpenCode the safety locks know (main/poe2/ai/opencode.ts). */
const NEWEST_KNOWN = 2

/** Why a conversation did not open, when the fault is of the AI's program on this PC; null when not. */
export function whyProgramRefused(error: unknown): ProgramRefusal | null {
  if (
    error instanceof StructuredAgentSessionCreateError &&
    agentSessionRefusalNamesTooOldCli(error.refusal)
  ) {
    return 'outdated'
  }
  if (error instanceof StructuredAgentSessionCreateRefusalError && error.hostReason) {
    return error.hostReason === PROGRAM_TOO_OLD_REASON
      ? 'outdated'
      : error.hostReason === 'agent'
        ? 'wontStart'
        : null
  }
  // Our own safety locks (main/poe2/ai) refuse in these words.
  const words = error instanceof Error ? error.message : String(error)
  if (words.includes('Update it.')) {
    return 'outdated'
  }
  const [, version] = /version "(.*)" is not recognized/.exec(words) ?? []
  if (version === undefined) {
    return null
  }
  const major = Number(/^v?(\d+)\./.exec(version)?.[1] ?? Number.NaN)
  return major > NEWEST_KNOWN ? 'tooNew' : major === 0 ? 'outdated' : 'wontStart'
}
