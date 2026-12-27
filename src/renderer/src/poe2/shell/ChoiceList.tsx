import { useId } from 'react'

/** One choice out of a few, in the app's rows. */
export function ChoiceList<T extends string>(props: {
  label: string
  value: T
  options: readonly { value: T; label: string; hint?: string }[]
  onChange: (value: T) => void
}): React.JSX.Element {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={props.label}>
      {props.options.map((option) => (
        <label key={option.value} className="choice">
          <input
            type="radio"
            name={name}
            checked={option.value === props.value}
            onChange={() => props.onChange(option.value)}
          />
          <span>
            <b>{option.label}</b>
            {option.hint ? <small>{option.hint}</small> : null}
          </span>
        </label>
      ))}
    </div>
  )
}
