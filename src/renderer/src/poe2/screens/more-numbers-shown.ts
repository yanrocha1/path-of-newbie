import type { WeaponSet } from '../../../../shared/poe2/live'
import { useBuildNumbers } from '../build/build-numbers'
import { useShownCharacter } from '../build/shown-character'
import type { CheckTarget } from '../check-up/check-light'
import { useText } from '../i18n/use-text'

export type FurtherNumber = {
  readonly label: string
  readonly value: string
  /** What a notice of the check-up can point at. */
  readonly target?: CheckTarget
}

const ATTRIBUTES = ['strength', 'dexterity', 'intelligence'] as const

/** What else the engine knows of the stage. A number it did not give is not in the list. */
export function useFurtherNumbers(weaponSet?: WeaponSet): readonly FurtherNumber[] {
  const { t, n } = useText()
  const { ofMinion, critChance, uses, effectiveLife, armour, evasion } = useBuildNumbers(weaponSet)
  const character = useShownCharacter(weaponSet)
  const more = character?.more
  // Without the pieces these would be far below what the person has.
  const ofPieces = (value: number | null | undefined) => (character?.withoutItems ? null : value)
  const known = (
    label: string,
    value: number | null | undefined,
    { unit = '', target }: { unit?: string; target?: CheckTarget } = {}
  ): readonly FurtherNumber[] =>
    value == null ? [] : [{ label, value: `${n(value, 2)}${unit}`, target }]
  const ofMain = (key: 'critChance' | 'usesPerSecond'): string =>
    ofMinion ? `${t(key)} (${t('ofMinion')})` : t(key)
  return [
    ...known(ofMain('critChance'), critChance, { unit: '%' }),
    ...known(ofMain('usesPerSecond'), uses),
    ...known(t('effectiveLife'), ofPieces(more?.effectiveLife ?? effectiveLife)),
    ...known(t('armour'), ofPieces(armour)),
    ...known(t('evasion'), ofPieces(evasion)),
    ...ATTRIBUTES.flatMap((id) => known(t(id), more?.attributes[id], { target: id }))
  ]
}
