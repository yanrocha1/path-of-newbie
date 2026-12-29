import type { GameWords } from '../../../../shared/poe2/game-language'
import { useGameTextsLanguage } from '../preferences/game-texts-language'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useGameTexts, useWordsIn } from './game-texts'

/** Names in the language of the person's game; what the game says of them, in the app's or as they
 *  chose in Settings. */
export const useGameWords = (): GameWords =>
  useWordsIn(
    usePoe2Preferences((state) => state.gameLanguage),
    useGameTextsLanguage()
  )

/** The person wants the game's words in Portuguese and the app was made without them. */
export function useMissingGameTexts(): boolean {
  const names = usePoe2Preferences((state) => state.gameLanguage)
  const isWanted = [names, useGameTextsLanguage()].includes('pt')
  useGameWords()
  return useGameTexts((state) => isWanted && state.portugueseRead && !state.portugueseVersion)
}
