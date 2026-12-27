import type { AiEntry } from '../ai/ai-registry'

/** One line, one step per screen. */
export type SetupStep =
  | 'name'
  | 'language'
  | 'spoilers'
  | 'ai'
  | 'connector'
  | 'account'
  | 'character'
  | 'play'
  | 'ready'

/** What the person counts: the AI's program and account are inside the choice of the AI. */
export type CountedStep = Exclude<SetupStep, 'connector' | 'account'>

export const countedStep = (step: SetupStep): CountedStep =>
  step === 'connector' || step === 'account' ? 'ai' : step

export const countedPath = (path: readonly SetupStep[]): readonly CountedStep[] => [
  ...new Set(path.map(countedStep))
]

/** What the app can see for itself, so the person is never asked for it. */
export type Solved = { connector: boolean; account: boolean }

/** The steps this person walks: a free AI has no account, and the preferences reopen only a piece.
 *  Who began before the app asked for a name is not asked. */
export function setupPath(
  ai: AiEntry,
  only: SetupStep | null,
  asksName = true
): readonly SetupStep[] {
  const connection: SetupStep[] =
    ai.account === 'free' ? ['ai', 'connector'] : ['ai', 'connector', 'account']
  if (only) {
    return only === 'ai' ? connection : [only]
  }
  // The build comes when there is already someone to talk to about it.
  const steps: SetupStep[] = ['language', 'spoilers', ...connection, 'character', 'play', 'ready']
  return asksName ? ['name', ...steps] : steps
}

export function isSolved(step: SetupStep, solved: Solved): boolean {
  return (step === 'connector' && solved.connector) || (step === 'account' && solved.account)
}

/** The next screen that still has something to ask, or null at the end. */
export function stepAfter(
  path: readonly SetupStep[],
  step: SetupStep,
  solved: Solved
): SetupStep | null {
  return path.slice(path.indexOf(step) + 1).find((next) => !isSolved(next, solved)) ?? null
}

/** Without an AI there is no connector, and without the connector no signing in: they wait together. */
export function stepAfterSkipping(
  path: readonly SetupStep[],
  step: SetupStep,
  solved: Solved
): SetupStep | null {
  return stepAfter(path, step, {
    connector: solved.connector || step === 'ai',
    account: solved.account || step === 'ai' || step === 'connector'
  })
}

export function stepBefore(
  path: readonly SetupStep[],
  step: SetupStep,
  solved: Solved
): SetupStep | null {
  return path.slice(0, path.indexOf(step)).findLast((prior) => !isSolved(prior, solved)) ?? null
}
