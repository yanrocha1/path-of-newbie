import type { Look } from './Button'
import './common.css'
import './set-in.css'

type SwitchProps = Look & {
  id?: string
  on: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
  waiting?: boolean
} & ({ name: string } | { 'aria-labelledby': string; 'aria-describedby'?: string })

/** On is cream, with the knob to the right: never the colour alone. */
export function Switch({ on, onChange, waiting, ...props }: SwitchProps): React.JSX.Element {
  const { name, ...button } = { name: undefined, ...props }
  return (
    <button
      {...button}
      type="button"
      role="switch"
      className="po-switch"
      aria-checked={on}
      aria-label={name}
      aria-busy={waiting || undefined}
      aria-disabled={waiting || undefined}
      onClick={() => (waiting ? undefined : onChange(!on))}
    />
  )
}
