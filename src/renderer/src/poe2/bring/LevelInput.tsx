import { LAST_LEVEL } from '../../../../shared/poe2/build'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useText } from '../i18n/use-text'

/** The level a phase begins at, to correct. */
export function LevelInput(props: {
  name: string
  level: number
  /** Told only when they leave the field: the list goes in the new order, and typing "31" is no "3". */
  late?: boolean
  onLevel: (level: number) => void
}): React.JSX.Element {
  const { name, level, late = false, onLevel } = props
  const { t } = useText()
  const tell = ({ valueAsNumber: said }: HTMLInputElement): boolean => {
    const isLevel = Number.isInteger(said) && said >= 1 && said <= LAST_LEVEL
    if (isLevel && said !== level) {
      onLevel(said)
    }
    return isLevel
  }
  return (
    <label>
      <input
        type="number"
        min={1}
        max={LAST_LEVEL}
        aria-label={t('partsLevelOf', { name })}
        defaultValue={level}
        onChange={({ target }) => {
          if (!late) {
            tell(target)
          }
        }}
        onKeyDown={(event) => {
          if (late && event.key === 'Enter' && !isImeOwnedKeyboardEvent(event)) {
            event.currentTarget.blur()
          }
        }}
        // What is no level goes back to the one that counts.
        onBlur={({ target }) => {
          if (!late || !tell(target)) {
            target.value = String(level)
          }
        }}
      />
    </label>
  )
}
