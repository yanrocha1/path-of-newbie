import { Icon, type IconName } from '../shell/Icon'
import '../styles/poe2-change-line.css'

/** What the AI changed at once because the person asked: one line, and one press takes it back. */
export function ChangeLine(props: {
  icon: IconName
  said: string
  undo: { readonly words: string; readonly press: () => void } | null
  disabled?: boolean
  problem?: string | null
}): React.JSX.Element {
  const { icon, said, undo, disabled = false, problem } = props
  return (
    <div className="change-line">
      <Icon name={icon} inherit />
      <span role="status">{said}</span>
      {undo ? (
        <button type="button" disabled={disabled} onClick={undo.press}>
          {undo.words}
        </button>
      ) : null}
      {problem ? <em role="alert">{problem}</em> : null}
    </div>
  )
}
