import type { GameWords } from '../../../../shared/poe2/game-language'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useGameTexts, useWordsIn } from './game-texts'

/** Names and lines in the language of the person's game. */
export const useGameWords = (): GameWords =>
  useWordsIn(usePoe2Preferences((state) => state.gameLanguage))

/** The person wants the game's names in Portuguese and the app was made without them. */
export function useMissingGameTexts(): boolean {
  const isWanted = usePoe2Preferences((state) => state.gameLanguage === 'pt')
  useGameWords()
  return useGameTexts((state) => isWanted && state.portugueseRead && !state.portugueseVersion)
}
