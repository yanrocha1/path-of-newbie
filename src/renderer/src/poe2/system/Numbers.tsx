import { useText } from '../i18n/use-text'
import { Icon, type IconName } from '../shell/Icon'
import './common.css'
import './numbers.css'

/** A number of the character, with how much is missing or that it cannot go higher. */
export type AmountProps = {
  name: string
  value: string
  symbol?: IconName
  /** After the value, smaller: the total it is part of. */
  of?: string
  /** Under it, in the words of the screen: "faltam 17", "no limite". */
  note?: string
  /** It is at its limit: the note goes green. */
  full?: boolean
}

export function Amount(props: AmountProps): React.JSX.Element {
  const { name, value, symbol, of, note, full } = props
  return (
    <div className="po-amount">
      <dt>
        {symbol ? <Icon name={symbol} size={18} /> : null}
        {name}
      </dt>
      <dd>
        <b>
          {value}
          {of ? <small>/{of}</small> : null}
        </b>
        {note ? <span data-full={full || undefined}>{note}</span> : null}
      </dd>
    </div>
  )
}

/** The numbers in one row; in a narrow place they go on to the next one. */
export function AmountStrip(props: {
  label: string
  /** The numbers of the build, not of today: in the dashed line of the goal. */
  goal?: boolean
  amounts: readonly AmountProps[]
}): React.JSX.Element {
  return (
    <div className="po-amounts" data-goal={props.goal || undefined}>
      <dl
        aria-label={props.label}
        style={{ '--count': props.amounts.length } as React.CSSProperties}
      >
        {props.amounts.map((amount) => (
          <Amount key={amount.name} {...amount} />
        ))}
      </dl>
    </div>
  )
}

/** How a number changed. Green goes up and coral goes down, always with the arrow. */
export type Turn = 'better' | 'worse' | 'same'

export function Change(props: {
  turn: Turn
  children: React.ReactNode
  /** The one number a screen is about. */
  big?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { turn, children, big } = props
  return (
    <span className="po-change" data-turn={turn} data-big={big || undefined}>
      {turn === 'same' ? null : (
        <span className="po-said">{t(turn === 'better' ? 'sysBetter' : 'sysWorse')} </span>
      )}
      {children}
    </span>
  )
}

/** How much of something is done, with the count in words over the line. */
export function Progress(props: {
  /** What was done, at the start; what is missing, at the end. */
  done: string
  missing?: string
  value: number
  of: number
}): React.JSX.Element {
  const { done, missing, value, of } = props
  return (
    <div className="po-progress">
      <p>
        <b>{done}</b>
        <span>{missing}</span>
      </p>
      {/* The words over it say it already. */}
      <span aria-hidden="true">
        <i style={{ width: `${of > 0 ? Math.min(100, (value / of) * 100) : 0}%` }} />
      </span>
    </div>
  )
}
