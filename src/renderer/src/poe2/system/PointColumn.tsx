import './common.css'
import './path.css'

/** The point the column is about, over what it gives. Round in the tree, six sides in the atlas. */
export function PointHead(props: {
  picture: React.ReactNode
  shape?: 'round' | 'six'
  above: string
  title: string
  /** The next one of the build: the ember line around it. */
  next?: boolean
}): React.JSX.Element {
  const { picture, shape = 'round', above, title, next } = props
  return (
    <header className="po-point">
      <span data-shape={shape} data-next={next || undefined}>
        {picture}
      </span>
      <div>
        <p>{above}</p>
        <h2>{title}</h2>
      </div>
    </header>
  )
}

/** The choices inside a point, with their number in the game. The one to pick is the next step of
 *  the screen, so it is the only full ember there. The choosing is done in the game, not here. */
export function PointOptions(props: {
  label: string
  options: readonly { title: string; text?: string }[]
  /** The number of the one to pick, from 1. */
  pick: number
}): React.JSX.Element {
  return (
    <ol className="po-options" aria-label={props.label}>
      {props.options.map(({ title, text }, place) => (
        <li key={title} aria-current={place + 1 === props.pick || undefined}>
          <b>{place + 1}</b>
          <span>
            {title}
            {text ? <small>{text}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  )
}
