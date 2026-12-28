import type { ComponentProps } from 'react'
import { useText } from '../i18n/use-text'
import { Icon, type IconName } from '../shell/Icon'
import { NameTip } from './NameTip'
import './common.css'
import './press.css'

/** Only the catalogue sets it, to show a state that needs a mouse or a finger. */
export type Look = { 'data-look'?: 'hover' | 'press' | 'focus' }

type Press = Omit<ComponentProps<'button'>, 'aria-pressed'> &
  Look & {
    /** Working on what was asked: it keeps its place and its words, and takes no press. */
    waiting?: boolean
    /** For what stays on or off: chosen is cream. */
    chosen?: boolean
  }

function pressOf({ waiting, chosen, onClick, ...button }: Press): ComponentProps<'button'> {
  return {
    type: 'button',
    ...button,
    'aria-pressed': chosen,
    'aria-busy': waiting || undefined,
    // Not `disabled`: that would take the keyboard away from it in the middle of the work.
    'aria-disabled': waiting || undefined,
    onClick: (event) => (waiting ? event.preventDefault() : onClick?.(event))
  }
}

/** `main`: the next step, once in a screen. `plain`: any other. `word`: what gives way to them. */
export function Button(
  props: Press & { kind?: 'main' | 'plain' | 'word'; symbol?: IconName }
): React.JSX.Element {
  const { kind = 'plain', symbol, children, className = '', ...press } = props
  return (
    <button {...pressOf(press)} className={`po-button ${className}`} data-kind={kind}>
      {symbol ? <Icon name={symbol} inherit /> : null}
      <span>{children}</span>
      {press.waiting ? <Working /> : null}
    </button>
  )
}

/** A symbol alone. Its name is read aloud and shows under the mouse and the keyboard. */
export function IconButton(
  props: Press & {
    symbol: IconName
    name: string
    tip?: 'top' | 'right' | 'bottom' | 'left'
    /** With the light surface of a button, over a picture; else only the symbol. */
    raised?: boolean
  }
): React.JSX.Element {
  const { symbol, name, tip, raised, className = '', ...press } = props
  return (
    <NameTip name={name} side={tip}>
      <button
        {...pressOf(press)}
        className={`po-icon-button ${className}`}
        data-raised={raised || undefined}
        aria-label={name}
      >
        <Icon name={symbol} inherit size={22} />
        {press.waiting ? <Working /> : null}
      </button>
    </NameTip>
  )
}

/** The line that runs under what is working. */
function Working(): React.JSX.Element {
  const { t } = useText()
  return (
    <span className="po-working">
      <span className="po-said">{t('sysWorking')}</span>
    </span>
  )
}
