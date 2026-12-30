import type { AiEntry } from '../ai/ai-registry'

/** `want` asks whether to have an AI at all; `ai` is which one. */
export type SetupStep =
  | 'want'
  | 'ai'
  | 'connector'
  | 'account'
  | 'bot'
  | 'character'
  | 'told'
  | 'play'
  | 'ready'

/** What the person counts: each of the three takes one or a few screens. */
export type CountedStep = 'ai' | 'bot' | 'character'

export const countedStep = (step: SetupStep): CountedStep =>
  step === 'bot'
    ? 'bot'
    : step === 'character' || step === 'told' || step === 'play' || step === 'ready'
      ? 'character'
      : 'ai'

export const countedPath = (path: readonly SetupStep[]): readonly CountedStep[] => [
  ...new Set(path.map(countedStep))
]

/** What the app can see for itself, so the person is never asked for it; without an AI, all that is
 *  about one; and in a version with nothing to tell, that step. */
export type Solved = { connector: boolean; account: boolean; withoutAi?: boolean; told?: boolean }

/** The steps this person walks: a free AI has no account, and what is already used reopens only a
 *  piece. */
export function setupPath(ai: AiEntry, only: SetupStep | null): readonly SetupStep[] {
  const connection: SetupStep[] =
    ai.account === 'free' ? ['ai', 'connector'] : ['ai', 'connector', 'account']
  if (only) {
    return only === 'ai' ? connection : [only]
  }
  // The build comes when there is already someone to talk to about it.
  return ['want', ...connection, 'bot', 'character', 'told', 'play', 'ready']
}

export function isSolved(step: SetupStep, solved: Solved): boolean {
  return (
    (solved.withoutAi === true &&
      (countedStep(step) === 'ai' ? step !== 'want' : step === 'bot')) ||
    (step === 'connector' && solved.connector) ||
    (step === 'account' && solved.account) ||
    (step === 'told' && solved.told === true)
  )
}

/** The next screen that still has something to ask, or null at the end. */
export function stepAfter(
  path: readonly SetupStep[],
  step: SetupStep,
  solved: Solved
): SetupStep | null {
  return path.slice(path.indexOf(step) + 1).find((next) => !isSolved(next, solved)) ?? null
}

/** Without the connector there is no signing in: they wait together. */
export function stepAfterSkipping(
  path: readonly SetupStep[],
  step: SetupStep,
  solved: Solved
): SetupStep | null {
  return stepAfter(path, step, {
    ...solved,
    account: solved.account || step === 'connector'
  })
}

export function stepBefore(
  path: readonly SetupStep[],
  step: SetupStep,
  solved: Solved
): SetupStep | null {
  return path.slice(0, path.indexOf(step)).findLast((prior) => !isSolved(prior, solved)) ?? null
}
