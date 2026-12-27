import { useId } from 'react'

export type ChoiceCard<T extends string> = {
  value: T
  label: React.ReactNode
  hint?: string
  tag?: string
  picture?: React.ReactNode
}

/** A few big cards, one of them chosen. */
export function ChoiceCards<T extends string>(props: {
  label: string
  value: T
  options: readonly ChoiceCard<T>[]
  onChange: (value: T) => void
}): React.JSX.Element {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={props.label} className="cards">
      {props.options.map((option) => (
        <label key={option.value} className="card">
          <input
            type="radio"
            name={name}
            checked={option.value === props.value}
            onChange={() => props.onChange(option.value)}
          />
          {option.picture}
          <span>
            <b>
              {option.label}
              {option.tag ? <small>{option.tag}</small> : null}
            </b>
            {option.hint ? <span>{option.hint}</span> : null}
          </span>
        </label>
      ))}
    </div>
  )
}
