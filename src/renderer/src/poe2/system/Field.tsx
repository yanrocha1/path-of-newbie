import { useId, type ComponentProps } from 'react'
import { Icon, type IconName } from '../shell/Icon'
import type { Look } from './Button'
import './common.css'
import './set-in.css'

/** One line to write in, with its name over it. `problem` says what is wrong and how to go on. */
export function Field(
  props: Omit<ComponentProps<'input'>, 'id'> &
    Look & {
      label: string
      /** Where the symbol and the hint already say it; still read aloud. */
      labelHidden?: boolean
      symbol?: IconName
      problem?: string
      waiting?: boolean
    }
): React.JSX.Element {
  const { label, labelHidden, symbol, problem, waiting, 'data-look': look, ...input } = props
  const id = useId()
  return (
    <div className="po-field">
      <label htmlFor={id} className={labelHidden ? 'po-said' : undefined}>
        {label}
      </label>
      <span className="po-field-box" data-look={look} data-problem={problem ? true : undefined}>
        {symbol ? <Icon name={symbol} inherit /> : null}
        <input
          {...input}
          id={id}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-busy={waiting || undefined}
        />
        {waiting ? <span className="po-working" /> : null}
      </span>
      {problem ? (
        <p id={`${id}-problem`} role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  )
}
