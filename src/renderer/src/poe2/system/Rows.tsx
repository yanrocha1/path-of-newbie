import { useId } from 'react'
import { HighlightMark } from '../highlight/HighlightMark'
import { Icon, type IconName } from '../shell/Icon'
import { Ember } from '../shell/Ember'
import type { Look } from './Button'
import { numberOf, pressAndTip, tipThatOpens, type PointedAt } from './PieceFrame'
import './common.css'
import './rows.css'

/** One line of a list: only a thin line between it and the next. Goes inside a `Rows`. */
export function ListRow(
  props: Look &
    PointedAt & {
      /** The picture of a gem or of a point; round. Or `PieceFrame size="small"`. */
      picture?: React.ReactNode
      /** Its place in the order. */
      order?: number
      title: string
      text?: string
      /** At the end: a price, what changes, a mark. */
      aside?: React.ReactNode
      onPress?: () => void
      /** The mouse or the keyboard came to it, or left. */
      onOver?: (isOver: boolean) => void
      /** The open one. */
      chosen?: boolean
      disabled?: boolean
      waiting?: boolean
    }
): React.JSX.Element {
  const { picture, order, title, text, aside, onPress, onOver, chosen, disabled, waiting, lit } =
    props
  const tip = tipThatOpens(props.tip)
  const inside = (
    <>
      {order === undefined ? null : <span>{order}</span>}
      {picture}
      <span className="po-row-words">
        <b>{title}</b>
        {text ? <span>{text}</span> : null}
      </span>
      {aside ? <span className="po-row-aside">{aside}</span> : null}
      <HighlightMark number={numberOf(lit)} />
    </>
  )
  return (
    <li className="po-row">
      {onPress || tip ? (
        <button
          type="button"
          {...tip}
          data-lit={lit ? '' : undefined}
          data-look={props['data-look']}
          aria-current={chosen || undefined}
          aria-busy={waiting || undefined}
          disabled={disabled}
          onClick={pressAndTip(onPress, tip)}
          {...(onOver && {
            onPointerEnter: () => onOver(true),
            onPointerLeave: () => onOver(false),
            onFocus: () => onOver(true),
            onBlur: () => onOver(false)
          })}
        >
          {inside}
        </button>
      ) : (
        <div data-lit={lit ? '' : undefined} aria-busy={waiting || undefined}>
          {inside}
        </div>
      )}
    </li>
  )
}

export function Rows(props: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <ul className="po-rows" aria-label={props.label}>
      {props.children}
    </ul>
  )
}

const NOTICE_ICON = {
  warning: 'alert',
  good: 'accept',
  bad: 'alert',
  calm: 'bell'
} as const satisfies Record<string, IconName>

/** What happened, in one line, and at most one thing to do about it. */
export function Notice(props: {
  tone?: keyof typeof NOTICE_ICON
  title: string
  text?: string
  /** A `Button` of the plain or the word kind. */
  action?: React.ReactNode
}): React.JSX.Element {
  const { tone = 'calm', title, text, action } = props
  return (
    <div className="po-notice" data-tone={tone} role={tone === 'bad' ? 'alert' : 'status'}>
      <Icon name={NOTICE_ICON[tone]} inherit size={26} />
      <p>
        <b>{title}</b> {text}
      </p>
      {action}
    </div>
  )
}

/** The whole place while there is nothing to show: it is coming, there is none yet, or it failed.
 *  Says what to do next, and the button does it. */
export function Moment(props: {
  kind: 'waiting' | 'empty' | 'failed'
  title: string
  text?: string
  action?: React.ReactNode
}): React.JSX.Element {
  const { kind, title, text, action } = props
  const id = useId()
  return (
    <section
      className="po-moment"
      aria-labelledby={id}
      aria-busy={kind === 'waiting' || undefined}
      data-kind={kind}
    >
      {kind === 'failed' ? (
        <Icon name="alert" inherit size={40} />
      ) : (
        <Ember moving={kind === 'waiting'} size={56} />
      )}
      <div role={kind === 'failed' ? 'alert' : 'status'}>
        <h2 id={id}>{title}</h2>
        {text ? <p>{text}</p> : null}
      </div>
      {action}
    </section>
  )
}
