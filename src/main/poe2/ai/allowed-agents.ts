import { isAiHere } from '../../../shared/poe2/ais-here'
import type { ReadOnlySessionMode } from '../../bots/bot-look-around-policy'

/** Only the AIs this app ships safety locks for (`opencode2` is OpenCode 2.x's binary alias). */
export const POE2_ALLOWED_AI_AGENTS: ReadonlySet<string> = new Set(
  ['claude', 'codex', 'opencode', 'opencode2', 'antigravity'].filter(isAiHere)
)

export function isPoe2AllowedAiAgent(agent: string): boolean {
  return POE2_ALLOWED_AI_AGENTS.has(agent)
}

/** Fail closed: no unregistered or unhardened AI provider may ever be launched by this app. */
export function assertPoe2AllowedAiAgent(agent: string): void {
  if (!isPoe2AllowedAiAgent(agent)) {
    throw new Error(`AI provider "${agent}" is not allowed in Path of Newbie.`)
  }
}

/** Fail closed: every conversation launch must carry the game-helper lock, never null or another mode. */
export function assertPoe2GameHelperMode(
  agent: string,
  readOnly: ReadOnlySessionMode | null | undefined
): asserts readOnly is 'game-helper' {
  assertPoe2AllowedAiAgent(agent)
  if (readOnly !== 'game-helper') {
    throw new Error(
      `Refused to launch "${agent}" without game-helper safety locks (mode=${String(readOnly ?? 'none')}).`
    )
  }
}
