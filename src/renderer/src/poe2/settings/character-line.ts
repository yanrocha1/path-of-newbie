import { artName } from '../art/class-art'
import { levelText } from '../build/level-text'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { useIsInGame } from '../playing/live-character'

/** Who the player is playing, in one short line. `onlyKnown` leaves out a level nobody said. `asPlayed`
 *  has the class the game tells, which is not yet the ascendancy of the build. */
export function useCharacterLine({ onlyKnown = false, asPlayed = false } = {}): string {
  const { t } = useText()
  const character = useShownCharacter()
  const isInGame = useIsInGame()
  const inGame = useLive(({ state }) => state?.className ?? null)
  if (!character) {
    return t('withoutCharacter')
  }
  const played = asPlayed && isInGame && !character.example && inGame ? artName(inGame) : null
  return [
    played ?? (character.ascendancy || character.className),
    onlyKnown && character.level === null ? null : levelText({ t }, character.level),
    ...(character.example ? [t('example')] : [])
  ]
    .filter(Boolean)
    .join(' · ')
}
