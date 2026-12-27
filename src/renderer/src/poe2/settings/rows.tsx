import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import { useText } from '../i18n/use-text'

/** The same tile Orca's rows use, so every row starts with its icon. */
export function RowIcon({ icon: Icon }: { icon: LucideIcon }): React.JSX.Element {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-primary">
      <Icon className="size-4" aria-hidden />
    </span>
  )
}

/** What it is on the left, its control on the right. A row is only read; its control is pressed. */
export function OptionRow(props: {
  icon?: ReactNode
  label: string
  labelId?: string
  htmlFor?: string
  text?: ReactNode
  /** Under the label instead of beside it, for a control as wide as the card. */
  below?: boolean
  children?: ReactNode
}): React.JSX.Element {
  const Words = props.htmlFor ? 'label' : 'span'
  return (
    <div
      data-settings-row=""
      className={cn(
        'flex gap-x-3.5 gap-y-2.5 py-3',
        props.below ? 'flex-col' : 'flex-wrap items-center'
      )}
    >
      <div
        className={cn('flex min-w-0 items-center gap-3.5', props.below ? null : 'grow basis-60')}
      >
        {props.icon}
        <div className="min-w-0 flex-1">
          <Words
            id={props.labelId}
            htmlFor={props.htmlFor}
            className="block text-sm font-medium wrap-anywhere text-foreground"
          >
            {props.label}
          </Words>
          {props.text ? (
            <span className="mt-0.5 block text-settings-detail wrap-anywhere text-muted-foreground">
              {props.text}
            </span>
          ) : null}
        </div>
      </div>
      {props.children ? (
        <div className={props.below ? 'w-full' : 'ml-auto flex max-w-full items-center gap-2'}>
          {props.children}
        </div>
      ) : null}
    </div>
  )
}

/** One choice of a list, as wide as the card. */
export function RadioRow(props: {
  group: string
  label: ReactNode
  text: string
  picture?: ReactNode
  checked: boolean
  onPick: () => void
}): React.JSX.Element {
  const { checked } = props
  return (
    <label
      data-settings-row=""
      className={cn(
        '-mx-5 flex cursor-pointer items-center gap-3.5 px-5 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset active:bg-foreground/10',
        checked ? 'bg-accent' : 'hover:bg-foreground/5'
      )}
    >
      <input
        type="radio"
        className="sr-only"
        name={props.group}
        checked={checked}
        onChange={props.onPick}
      />
      {props.picture}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{props.label}</span>
        <span className="block text-settings-detail text-muted-foreground">{props.text}</span>
      </span>
      <span
        className={cn(
          'grid size-5 shrink-0 place-items-center rounded-full border-2',
          checked
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-muted-foreground/70'
        )}
      >
        {checked ? <Check className="size-3" strokeWidth={3.5} aria-hidden /> : null}
      </span>
    </label>
  )
}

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
        variant="outline-strong"
        size="sm"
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
      <Button key="cancel" variant="ghost" size="sm" autoFocus {...answer(stop)}>
        {t('cancel')}
      </Button>
      <Button
        variant="destructive"
        size="sm"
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
