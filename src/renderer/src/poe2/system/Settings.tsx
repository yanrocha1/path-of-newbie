import { useId } from 'react'
import { Icon } from '../shell/Icon'
import { Switch } from './Switch'
import { SymbolOf, type MenuSymbol } from './WindowFrame'
import './common.css'
import './window.css'

/** The settings about one thing, on one ground, with a thin line between them. */
export function SettingGroup(props: {
  /** The first group of a page may do without. */
  title?: string
  /** What holds for all of them, under the title. */
  about?: React.ReactNode
  /** What adds one more to the group, beside the title. */
  action?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const id = useId()
  const { title, about, action, children } = props
  const name = title ? <h3 id={id}>{title}</h3> : null
  return (
    <section className="po-settings" aria-labelledby={title ? id : undefined}>
      {action ? (
        <header>
          {name}
          {action}
        </header>
      ) : (
        name
      )}
      {about ? <p>{about}</p> : null}
      <div>{children}</div>
    </section>
  )
}

/** One line of the settings: what it is, what it does and, at the end, what changes it. */
export function SettingRow(props: {
  symbol?: MenuSymbol
  /** Where a drawing says it better than a symbol, as the mark of an AI. */
  picture?: React.ReactNode
  name: string
  text?: React.ReactNode
  /** What went wrong, under the text. */
  problem?: React.ReactNode
  /** A `Pick`, a `Choice` or a button; for a switch, `on` and `onChange` are enough. */
  children?: React.ReactNode
  /** Under the words, for what needs the width of the row. */
  below?: React.ReactNode
  on?: boolean
  onChange?: (on: boolean) => void
  /** Of the switch, for what leads to it from somewhere else. */
  id?: string
  disabled?: boolean
  waiting?: boolean
}): React.JSX.Element {
  const id = useId()
  const { symbol, picture, name, text, problem, children, below, on, onChange } = props
  const own = props.id ?? `${id}-switch`
  return (
    <div className="po-setting">
      <Tile symbol={symbol}>{picture}</Tile>
      <div>
        <b id={id}>{onChange ? <label htmlFor={own}>{name}</label> : name}</b>
        {text ? <p id={`${id}-text`}>{text}</p> : null}
        {problem ? (
          <p role="alert" data-problem="">
            {problem}
          </p>
        ) : null}
      </div>
      {children || onChange ? (
        <div className="po-setting-end">
          {children}
          {onChange ? (
            <Switch
              id={own}
              on={on === true}
              onChange={onChange}
              disabled={props.disabled}
              waiting={props.waiting}
              aria-labelledby={id}
              aria-describedby={text ? `${id}-text` : undefined}
            />
          ) : null}
        </div>
      ) : null}
      {below ? <div className="po-setting-below">{below}</div> : null}
    </div>
  )
}

function Tile(props: {
  symbol?: MenuSymbol | undefined
  children?: React.ReactNode
}): React.JSX.Element | null {
  const { symbol, children } = props
  return symbol || children ? (
    <span className="po-setting-symbol">{children ?? (symbol && <SymbolOf of={symbol} />)}</span>
  ) : null
}

/** One out of many, each with its own line; all go in one `role="radiogroup"`. */
export function SettingOption(props: {
  group: string
  symbol?: MenuSymbol
  picture?: React.ReactNode
  name: React.ReactNode
  text?: React.ReactNode
  checked: boolean
  onPick: () => void
}): React.JSX.Element {
  const { group, symbol, picture, name, text, checked, onPick } = props
  return (
    <label className="po-setting" data-press="">
      <input type="radio" name={group} checked={checked} onChange={onPick} />
      <Tile symbol={symbol}>{picture}</Tile>
      <div>
        <b>{name}</b>
        {text ? <p>{text}</p> : null}
      </div>
      <span className="po-setting-mark">
        {checked ? <Icon name="accept" inherit size={14} /> : null}
      </span>
    </label>
  )
}

/** A line that is pressed as a whole, and opens something. */
export function SettingOpen(props: {
  symbol?: MenuSymbol
  picture?: React.ReactNode
  name: string
  text?: React.ReactNode
  /** Said at the end, before the arrow. */
  end?: React.ReactNode
  /** For what opens right under it. */
  expanded?: boolean
  /** What pressing it does, when the name alone does not say. */
  label?: string
  onOpen: () => void
}): React.JSX.Element {
  const { symbol, picture, name, text, end, expanded, label, onOpen } = props
  return (
    <button
      type="button"
      className="po-setting"
      data-press=""
      aria-expanded={expanded}
      aria-label={label}
      onClick={onOpen}
    >
      <Tile symbol={symbol}>{picture}</Tile>
      <div>
        <b>{name}</b>
        {text ? <p>{text}</p> : null}
      </div>
      <span className="po-setting-end">
        {end}
        <Icon name="arrow" inherit size={16} />
      </span>
    </button>
  )
}

/** Only words, or something of another size, between the lines of a group. */
export function SettingNote(props: {
  /** Said aloud when it changes; `alert` also for what went wrong. */
  role?: 'status' | 'alert'
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="po-setting" data-note="" role={props.role}>
      {props.children}
    </div>
  )
}
