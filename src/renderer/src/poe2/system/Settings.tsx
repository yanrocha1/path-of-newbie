import { useId } from 'react'
import { Icon, type IconName } from '../shell/Icon'
import { Switch } from './Switch'
import './common.css'
import './window.css'

/** The settings about one thing, on one ground, with a thin line between them. */
export function SettingGroup(props: {
  /** The first group of a page may do without. */
  title?: string
  children: React.ReactNode
}): React.JSX.Element {
  const id = useId()
  const { title, children } = props
  return (
    <section className="po-settings" aria-labelledby={title ? id : undefined}>
      {title ? <h3 id={id}>{title}</h3> : null}
      <div>{children}</div>
    </section>
  )
}

/** One line of the settings: what it is, what it does and, at the end, what changes it. */
export function SettingRow(props: {
  symbol: IconName
  name: string
  text?: string
  /** A `Pick`, a `Choice` or a button; for a switch, `on` and `onChange` are enough. */
  children?: React.ReactNode
  on?: boolean
  onChange?: (on: boolean) => void
  disabled?: boolean
  waiting?: boolean
}): React.JSX.Element {
  const id = useId()
  const { symbol, name, text, children, on, onChange, disabled, waiting } = props
  return (
    <div className="po-setting">
      <span className="po-setting-symbol">
        <Icon name={symbol} inherit size={18} />
      </span>
      <div>
        <b id={id}>{name}</b>
        {text ? <p id={`${id}-text`}>{text}</p> : null}
      </div>
      {children ??
        (onChange ? (
          <Switch
            on={on === true}
            onChange={onChange}
            disabled={disabled}
            waiting={waiting}
            aria-labelledby={id}
            aria-describedby={text ? `${id}-text` : undefined}
          />
        ) : null)}
    </div>
  )
}
