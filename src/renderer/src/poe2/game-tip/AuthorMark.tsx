import { Icon } from '../shell/Icon'

/** The quiet sign that the hint here has a tip of the build's author. */
export function AuthorMark({ label }: { label: string }): React.JSX.Element {
  return (
    <span className="author-mark" role="img" aria-label={label} title={label}>
      <Icon name="note" size={14} />
    </span>
  )
}
