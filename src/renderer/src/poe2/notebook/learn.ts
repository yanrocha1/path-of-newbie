import { create } from 'zustand'
import {
  foundIn,
  learningParts,
  learningQuestion,
  newFor,
  type FoundLine
} from '../../../../shared/poe2/notebook/learning'
import { keepFound } from '../chat/notebook'
import { usePoe2Preferences } from '../preferences/preferences-store'

/** Kept outside the page: it goes on while the person looks at something else. */
export type Learning =
  | { readonly is: 'rest' }
  | { readonly is: 'reading' }
  | { readonly is: 'asking'; readonly part: number; readonly of: number }
  /** For the person to look at before anything is kept. */
  | { readonly is: 'found'; readonly lines: readonly FoundLine[]; readonly isPartial: boolean }
  | { readonly is: 'nothing' | 'no-past' | 'failed' }
  | { readonly is: 'kept'; readonly count: number }

export const useLearning = create<{ now: Learning }>(() => ({ now: { is: 'rest' } }))
const tell = (now: Learning): void => useLearning.setState({ now })

let running: AbortController | null = null

type Outside = {
  readonly read: (signal: AbortSignal) => Promise<readonly string[]>
  readonly ask: (question: string, signal: AbortSignal) => Promise<string>
}

/** Only by the person's own click: it uses their plan. One part that fails leaves the others. */
export async function learnFromPast({ read, ask }: Outside): Promise<void> {
  if (running) {
    return
  }
  const own = new AbortController()
  running = own
  const { signal } = own
  try {
    tell({ is: 'reading' })
    const parts = learningParts(await read(signal))
    signal.throwIfAborted()
    if (parts.length === 0) {
      tell({ is: 'no-past' })
      return
    }
    const found: FoundLine[] = []
    let failed = 0
    for (const [at, part] of parts.entries()) {
      tell({ is: 'asking', part: at + 1, of: parts.length })
      try {
        const answer = await ask(learningQuestion(part), signal)
        // Stopped, or all forgotten, while its conversation was being erased.
        signal.throwIfAborted()
        found.push(...foundIn(answer, part))
      } catch (error) {
        signal.throwIfAborted()
        failed += 1
        console.error('[poe2] a part of the past was not read', error)
      }
    }
    const lines = newFor(usePoe2Preferences.getState(), found)
    tell(
      failed === parts.length
        ? { is: 'failed' }
        : lines.length === 0
          ? { is: 'nothing' }
          : { is: 'found', lines, isPartial: failed > 0 }
    )
  } catch (error) {
    if (signal.aborted) {
      tell({ is: 'rest' })
      return
    }
    console.error('[poe2] the past was not read', error)
    tell({ is: 'failed' })
  } finally {
    running = null
  }
}

export const stopLearning = (): void => running?.abort()

/** "Forget me": nothing found stays, and what is being read stops. */
export function forgetLearning(): void {
  stopLearning()
  leaveFound()
}

export function dropFound(text: string): void {
  const { now } = useLearning.getState()
  if (now.is === 'found') {
    const lines = now.lines.filter((line) => line.text !== text)
    tell(lines.length === 0 ? { is: 'rest' } : { ...now, lines })
  }
}

export function keepAllFound(): void {
  const { now } = useLearning.getState()
  if (now.is === 'found') {
    tell({ is: 'kept', count: keepFound(now.lines) })
  }
}

export const leaveFound = (): void => tell({ is: 'rest' })
