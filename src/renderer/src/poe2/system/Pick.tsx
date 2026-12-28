import { Icon } from '../shell/Icon'
import type { Look } from './Button'
import './common.css'
import './set-in.css'

/** One out of many, closed until it is pressed. For two or three, `Choice` keeps all in sight. */
export function Pick<Value extends string>(
  props: Look & {
    label: string
    value: Value
    options: readonly { value: Value; name: string }[]
    onChange: (value: Value) => void
    disabled?: boolean
  }
): React.JSX.Element {
  const { label, value, options, onChange, disabled } = props
  return (
    <span className="po-pick" data-look={props['data-look']}>
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as Value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.name}
          </option>
        ))}
      </select>
      <Icon name="more" inherit size={16} />
    </span>
  )
}
