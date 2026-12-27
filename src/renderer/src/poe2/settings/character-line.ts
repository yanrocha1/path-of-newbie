import { levelText } from '../build/level-text'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'

/** Who the player is playing, in one short line. `onlyKnown` leaves out a level nobody said. */
export function useCharacterLine({ onlyKnown = false } = {}): string {
  const { t } = useText()
  const character = useShownCharacter()
  if (!character) {
    return t('withoutCharacter')
  }
  return [
    character.ascendancy || character.className,
    onlyKnown && character.level === null ? null : levelText({ t }, character.level),
    ...(character.example ? [t('example')] : [])
  ]
    .filter(Boolean)
    .join(' · ')
}
