import { Icon } from '../shell/Icon'
import '../styles/poe2-own-goal.css'

/** The person's piece here is not yet the one the build names. */
export function ToChangeMark({ label }: { label: string }): React.JSX.Element {
  return (
    <span className="to-change" role="img" aria-label={label} title={label}>
      <Icon name="change" size={12} inherit />
    </span>
  )
}
