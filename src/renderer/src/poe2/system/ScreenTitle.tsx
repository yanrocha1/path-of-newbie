import './common.css'
import './words.css'

/** The one title of a screen. `ember` is the part in italic: its last words, never all of it. */
export function ScreenTitle(props: {
  /** One line over it: what this is, not a second title. */
  above?: string
  title: string
  ember?: string
  /** Only where the words in ember are not the last ones. */
  after?: string
  /** For a name that is not short, or a screen that needs the height. */
  long?: boolean
  /** Over a picture, the words get a dark behind them. */
  overPicture?: boolean
  /** What it gives, how much is missing, the button. */
  children?: React.ReactNode
}): React.JSX.Element {
  const { above, title, ember, after, long, overPicture, children } = props
  return (
    <header
      className="po-title"
      data-long={long || undefined}
      data-over-picture={overPicture || undefined}
    >
      {above ? <p>{above}</p> : null}
      <h1>
        {title}
        {ember ? (
          <>
            {' '}
            <i>{ember}</i>
            {after ? ` ${after}` : null}
          </>
        ) : null}
      </h1>
      {children}
    </header>
  )
}
