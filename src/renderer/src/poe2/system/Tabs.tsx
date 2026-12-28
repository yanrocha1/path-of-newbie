import { Icon, type IconName } from '../shell/Icon'
import type { Look } from './Button'
import './common.css'
import './press.css'

/** The screens, or the steps of something: words with a line under the open one. */
export function Tabs<Id extends string>(props: {
  label: string
  tabs: readonly (Look & {
    id: Id
    name: string
    symbol?: IconName
    done?: boolean
    disabled?: boolean
  })[]
  open: Id
  onOpen: (id: Id) => void
}): React.JSX.Element {
  return (
    <nav className="po-tabs" aria-label={props.label}>
      {props.tabs.map(({ id, name, symbol, done, disabled, ...look }) => (
        <button
          key={id}
          type="button"
          {...look}
          data-done={done || undefined}
          disabled={disabled}
          aria-current={id === props.open ? 'page' : undefined}
          onClick={() => props.onOpen(id)}
        >
          {done ? <Icon name="accept" inherit /> : symbol ? <Icon name={symbol} inherit /> : null}
          {name}
        </button>
      ))}
    </nav>
  )
}
