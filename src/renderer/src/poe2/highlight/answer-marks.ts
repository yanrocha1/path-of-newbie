import { useEffect, useMemo } from 'react'
import type { HighlightTarget } from '../../../../shared/poe2/highlight-targets'
import { createMarkReader } from '../../../../shared/poe2/read-marks'
import { readSwapBlock } from '../../../../shared/poe2/swap'
import { showHighlights } from './highlight-store'
import { useMarkFinder } from './mark-finder'
import { useSwapTargets } from '../swap/swap-store'

const MOST_LIT = 3

/** The swap's pieces always light, and take no number from the words but the last ones. */
export function withSwapPieces(
  targets: readonly HighlightTarget[],
  pieces: readonly HighlightTarget[]
): readonly HighlightTarget[] {
  const more = pieces.filter((piece) => !targets.includes(piece)).slice(0, MOST_LIT)
  const kept = [...targets]
  while (kept.length + more.length > MOST_LIT) {
    kept.splice(
      kept.findLastIndex((target) => !pieces.includes(target)),
      1
    )
  }
  return [...kept, ...more]
}

/** The answer's words with only good marks left; the latest answer also lights its pieces. */
export function useAnswerMarks(
  answerId: string,
  source: string,
  { latest, arriving, swapId }: { latest: boolean; arriving: boolean; swapId: string | null }
): string {
  const find = useMarkFinder()
  const readAnswer = useMemo(() => createMarkReader(find), [find])
  const { text, targets: marked } = useMemo(
    () => readAnswer(readSwapBlock(source, arriving).text, arriving),
    [readAnswer, source, arriving]
  )
  const pieces = useSwapTargets(swapId)
  const targets = useMemo(() => withSwapPieces(marked, pieces), [marked, pieces])
  useEffect(() => {
    if (latest) {
      showHighlights(answerId, targets)
    }
  }, [answerId, latest, targets])
  return text
}
