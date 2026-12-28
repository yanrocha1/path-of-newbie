import './common.css'
import './set-in.css'

/** How much of a thing, from the least to the most, with the number beside it. */
export function Slide(props: {
  label: string
  value: number
  least: number
  most: number
  step: number
  /** The number as it is said. */
  said: string
  onChange: (value: number) => void
}): React.JSX.Element {
  const { label, value, least, most, step, said, onChange } = props
  return (
    <span className="po-slide">
      <input
        type="range"
        aria-label={label}
        aria-valuetext={said}
        min={least}
        max={most}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <span aria-hidden="true">{said}</span>
    </span>
  )
}
