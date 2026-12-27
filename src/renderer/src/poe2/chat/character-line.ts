import { useShownCharacter } from '../build/shown-character'
import { useCharacterLine as useLine } from '../settings/character-line'

/** Whose character a conversation is about; empty without one. */
export function useCharacterLine(): string {
  const line = useLine()
  return useShownCharacter() ? line : ''
}
