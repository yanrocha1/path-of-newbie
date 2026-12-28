import './common.css'
import './bots.css'

/** A drawing of the app that moves: an SVG of ours with its parts by name, or an image. The frames
 *  of an image stand side by side in one file, all of the same width; the first is the one at rest. */
export type Art = { svg: string } | { image: string; frames?: number; seconds?: number }

/** Stands still until the mouse or the keyboard is on the button it is in, or `moving`. */
export function Drawing(props: {
  art: Art
  /** Without it, the style of the place it is in decides. */
  size?: number
  /** Which of the movements of bots.css an SVG has. */
  look?: string
  moving?: boolean
  /** Without it, whoever listens is not told: the name is beside it. */
  said?: string
}): React.JSX.Element {
  const { art, size, look, moving, said } = props
  const frames = 'image' in art ? (art.frames ?? 1) : 1
  const place: React.CSSProperties & Record<`--${string}`, string | number> = {
    width: size,
    height: size
  }
  if ('image' in art) {
    place.backgroundImage = `url("${art.image}")`
    if (frames > 1) {
      place.backgroundSize = `${frames * 100}% 100%`
      place['--frames'] = frames
      place['--long'] = `${art.seconds ?? frames * 0.1}s`
    }
  }
  return (
    <span
      className="po-drawing"
      style={place}
      data-look-of={look}
      data-frames={frames > 1 || undefined}
      data-moving={moving || undefined}
      {...(said ? { role: 'img', 'aria-label': said } : { 'aria-hidden': true })}
      // Our own files, in the app; nothing from outside gets here.
      dangerouslySetInnerHTML={'svg' in art ? { __html: art.svg } : undefined}
    />
  )
}
