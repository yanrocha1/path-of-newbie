import { create } from 'zustand'
import type { HighlightTarget } from '../../../../shared/poe2/highlight-targets'

type HighlightState = {
  /** The answer that points at these pieces; another answer replaces them all. */
  answerId: string | null
  /** In order of mention, 1 to 3. */
  targets: readonly HighlightTarget[]
}

const NONE: HighlightState = { answerId: null, targets: [] }

/** Written only by the conversation; the screens only read it. */
export const useHighlights = create<HighlightState>(() => NONE)

/** Called on every step of an answer that is arriving, so an unchanged list writes nothing. */
export function showHighlights(answerId: string, targets: readonly HighlightTarget[]): void {
  const now = useHighlights.getState()
  if (now.answerId !== answerId || now.targets.join() !== targets.join()) {
    useHighlights.setState({ answerId, targets })
  }
}

export function clearHighlights(): void {
  useHighlights.setState(NONE)
}

/** The piece's number, 1 to 3, or null when the conversation does not point at it. With an answer,
 *  only that answer's: an older one keeps its words and loses its numbers. */
export function useHighlightNumber(target: HighlightTarget, answerId?: string): number | null {
  return useHighlights((state) => {
    const index =
      answerId === undefined || state.answerId === answerId ? state.targets.indexOf(target) : -1
    return index === -1 ? null : index + 1
  })
}
