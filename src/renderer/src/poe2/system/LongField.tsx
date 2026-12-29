import { useId, type ComponentProps } from 'react'
import type { Look } from './Button'
import './common.css'
import './set-in.css'

/** `Field` for more than one line. */
export function LongField(
  props: Omit<ComponentProps<'textarea'>, 'id'> & Look & { label: string; labelHidden?: boolean }
): React.JSX.Element {
  const { label, labelHidden, 'data-look': look, ...area } = props
  const id = useId()
  return (
    <div className="po-field">
      <label htmlFor={id} className={labelHidden ? 'po-said' : undefined}>
        {label}
      </label>
      <span className="po-field-box" data-look={look}>
        <textarea rows={3} {...area} id={id} />
      </span>
    </div>
  )
}
