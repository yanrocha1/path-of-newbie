import type { GameLanguage } from '../../../../shared/poe2/game-language'
import { usePoe2Preferences } from './preferences-store'
import type { Poe2Preferences } from './saved-preferences'

/** The language of what the game says of a thing: the app's, unless they want it as in the game. */
export const gameTextsLanguage = ({
  language,
  gameLanguage,
  gameTexts
}: Pick<Poe2Preferences, 'language' | 'gameLanguage' | 'gameTexts'>): GameLanguage =>
  gameTexts === 'game' ? gameLanguage : language

export const useGameTextsLanguage = (): GameLanguage => usePoe2Preferences(gameTextsLanguage)
