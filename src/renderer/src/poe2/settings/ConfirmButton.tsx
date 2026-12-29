import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'

/** The question shows where the first press was: a double click or a held Enter must not answer it. */
const TOO_SOON_MS = 500

function ignoreHeldKey(event: KeyboardEvent): void {
  if (event.repeat) {
    event.preventDefault()
  }
}

/** Asks once more, with Cancel selected, so nothing is lost by a stray click or key. */
export function ConfirmButton(props: {
  label: string
  confirm: string
  disabled?: boolean
  /** Starts at the question, for a control that already was the first press. */
  asking?: boolean
  onConfirm: () => void
  onCancel?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const [phase, setPhase] = useState<'rest' | 'asking' | 'back'>(props.asking ? 'asking' : 'rest')
  const [askedAt, setAskedAt] = useState(() => performance.now())
  const stop = (): void => {
    setPhase('back')
    props.onCancel?.()
  }
  const tooSoon = (): boolean => performance.now() - askedAt < TOO_SOON_MS
  const answer = (act: () => void) => ({
    onKeyDown: ignoreHeldKey,
    // An early press would also select the button, and the next Enter would answer.
    onMouseDown: (event: MouseEvent) => {
      if (tooSoon()) {
        event.preventDefault()
      }
    },
    onClick: () => {
      if (!tooSoon()) {
        act()
      }
    }
  })
  if (phase !== 'asking') {
    return (
      <Button
        key="ask"
        disabled={props.disabled}
        // Back from the question, the keyboard stays where it was.
        autoFocus={phase === 'back'}
        onKeyDown={ignoreHeldKey}
        onClick={() => {
          setAskedAt(performance.now())
          setPhase('asking')
        }}
      >
        {props.label}
      </Button>
    )
  }
  return (
    <>
      <Button key="cancel" kind="word" autoFocus {...answer(stop)}>
        {t('cancel')}
      </Button>
      <Button
        data-danger=""
        {...answer(() => {
          stop()
          props.onConfirm()
        })}
      >
        {props.confirm}
      </Button>
    </>
  )
}
