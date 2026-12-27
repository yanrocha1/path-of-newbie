import { useMemo } from 'react'
import type { BuildPhase } from '../../../../shared/poe2/build/phases'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { phaseName } from '../build/PhaseStrip'
import type { Poe2Texts } from '../i18n/texts'
import { useAhead } from './ahead-store'
import { aheadWords } from './ahead-words'
import { spiritWords } from './spirit-words'

/** What comes for the person in play, as the Playing tab and the second screen say it. Without the
 *  stages of a build there is nobody to say it of. */
export function useComing(
  texts: Poe2Texts,
  words: GameWords,
  phases: readonly BuildPhase[] | null
): Pick<PlayingView, 'ahead' | 'spirit'> {
  const { ahead, where } = useAhead()
  return useMemo(() => {
    if (!phases || !ahead) {
      return {}
    }
    const { next: lack, spirit } = ahead
    const gem = (name: string): string => words.name('gems', name)
    const stage = lack?.stage && phases.find(({ key }) => key === lack.stage)
    return {
      ...(spirit && { spirit: spiritWords(texts, gem, spirit) }),
      ...(lack && {
        ahead: aheadWords(
          texts,
          { gem, lines: words.lines },
          lack,
          where?.read ?? null,
          stage ? phaseName(texts, stage) : null
        )
      })
    }
  }, [texts, words, phases, ahead, where])
}
