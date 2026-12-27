import type { AiProblem } from '../../../../shared/poe2/windows/windows-state'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const WHY: Record<AiProblem, TextKey> = {
  'ai-limit': 'winWhyLimit',
  'ai-sign-in': 'winWhySignIn',
  'ai-offline': 'winWhyOffline',
  'ai-not-opened': 'winWhyNotOpened',
  'ai-stopped': 'winWhyStopped',
  'ai-over': 'winWhyOver',
  'ai-failed': 'winWhyFailed'
}

/** One line: what did not happen, and why. */
export function sayProblem(
  { t }: Poe2Texts,
  what: 'winNotAnswered' | 'winAnswerCut' | 'winLastNotAnswered',
  problem: AiProblem
): string {
  return t(what, { why: t(WHY[problem]) })
}

export const isAiProblem = (state: string | null): state is AiProblem =>
  state !== null && Object.hasOwn(WHY, state)
