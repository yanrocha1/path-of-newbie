import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { keybindingFromInputWithOptions } from '../../../../shared/keybindings/input'
import { readShortcut, type ShortcutProblem } from '../../../../shared/poe2/windows/shortcut'
import { useText, type TextKey } from '../i18n/use-text'
import { changeWindows } from './windows-store'

const PROBLEMS: Record<ShortcutProblem, TextKey> = {
  'needs-modifier': 'winShortcutModifier',
  reserved: 'winShortcutReserved',
  'not-a-key': 'winShortcutNotKey'
}

const ANY_KEY = { allowBareKeybindings: true, allowShiftOnlyKeybindings: true }

/** Shows the shortcut and, once pressed, waits for the new one. Esc keeps the old. */
export function ShortcutField(props: {
  shortcut: string
  onProblem: (problem: TextKey | null) => void
}): React.JSX.Element {
  const { t } = useText()
  const [choosing, setChoosing] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!choosing) {
      return
    }
    // Meanwhile the old keys are free, so pressing them again is only choosing them again.
    void changeWindows({ name: 'choosingShortcut', value: true })
    return () => void changeWindows({ name: 'choosingShortcut', value: false })
  }, [choosing])

  const choose = (event: React.KeyboardEvent): void => {
    if (!choosing || event.key === 'Tab') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') {
      setChoosing(false)
      props.onProblem(null)
      return
    }
    const pressed = keybindingFromInputWithOptions(event.nativeEvent, 'win32', ANY_KEY)
    if (!pressed.ok) {
      // Ctrl or Alt alone: the rest of the shortcut is still to come.
      if (!['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(event.key)) {
        props.onProblem(/^[a-z0-9]$/i.test(event.key) ? 'winShortcutModifier' : 'winShortcutNotKey')
      }
      return
    }
    const read = readShortcut(pressed.value)
    if (!read.ok) {
      props.onProblem(PROBLEMS[read.problem])
      return
    }
    props.onProblem(null)
    void changeWindows({ name: 'shortcut', value: read.accelerator }).then((changed) => {
      setChoosing(false)
      props.onProblem(changed ? null : 'winFailed')
    })
  }

  return (
    <>
      {choosing ? null : (
        <span className="flex gap-1">
          {props.shortcut.split('+').map((key) => (
            <kbd
              key={key}
              className="min-w-7 rounded-md border border-border border-b-2 bg-background px-2 py-0.5 text-center font-sans text-xs text-foreground"
            >
              {key}
            </kbd>
          ))}
        </span>
      )}
      <Button
        ref={button}
        variant="outline-strong"
        size="sm"
        aria-label={choosing ? t('winShortcutPress') : t('winShortcutChange')}
        onClick={() => setChoosing(true)}
        onKeyDown={choose}
        onBlur={() => setChoosing(false)}
      >
        {t(choosing ? 'winShortcutPress' : 'winShortcutChange')}
      </Button>
    </>
  )
}
