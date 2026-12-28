import { useId } from 'react'
import type { Look } from './Button'
import './common.css'
import './set-in.css'

/** One out of a few, all in sight. The arrows of the keyboard go from one to the next. */
export function Choice<Value extends string | number>(props: {
  label: string
  options: readonly (Look & {
    value: Value
    name: string
    /** In front of the name, as the mark of a set of weapons. */
    mark?: React.ReactNode
    disabled?: boolean
  })[]
  value: Value
  onChange: (value: Value) => void
  /** Only the marks are in sight; the names are still read aloud. */
  marksOnly?: boolean
  /** All with the same width, from side to side. */
  even?: boolean
}): React.JSX.Element {
  const group = useId()
  const { label, options, value, onChange, marksOnly, even } = props
  return (
    <div
      className="po-choice"
      role="radiogroup"
      aria-label={label}
      data-marks={marksOnly || undefined}
      data-even={even || undefined}
    >
      {options.map(({ value: own, name, mark, disabled, ...look }) => (
        <label key={own} {...look} title={marksOnly ? name : undefined}>
          <input
            type="radio"
            name={group}
            checked={own === value}
            disabled={disabled}
            onChange={() => onChange(own)}
          />
          {mark}
          <span className={marksOnly ? 'po-said' : undefined}>{name}</span>
        </label>
      ))}
    </div>
  )
}
