import './common.css'
import './bots.css'

/** A drawing of the app, SVG or WebP. One that moves has six frames side by side in the same file,
 *  all of the same width; the first is the one at rest. */
export type Art = { image: string; moves?: boolean }

/** Stands still. With frames, it plays them once when the mouse or the keyboard gets to the button
 *  it is in, and now and then while `moving`. */
export function Drawing(props: {
  art: Art
  /** Without it, the style of the place it is in decides. */
  size?: number
  moving?: boolean
  /** Without it, whoever listens is not told: the name is beside it. */
  said?: string
}): React.JSX.Element {
  const { art, size, moving, said } = props
  return (
    <span
      className="po-drawing"
      style={{ '--size': size, backgroundImage: `url("${art.image}")` } as React.CSSProperties}
      data-frames={art.moves}
      data-moving={moving || undefined}
      {...(said ? { role: 'img', 'aria-label': said } : { 'aria-hidden': true })}
    />
  )
}
