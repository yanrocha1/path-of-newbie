import './pieces.css'

/** As many dots as a square of the inventory has in the pictures of the app, and in those of the site
 *  with the density they come in (pictures/GamePicture.tsx). */
const DOTS_A_SQUARE = 108

/** The size of a picture says how many squares it takes: with it, all are drawn at one scale. */
function keepSquares({ target }: React.SyntheticEvent): void {
  if (target instanceof HTMLImageElement && target.naturalWidth > 0) {
    target.style.setProperty('--wide', String(target.naturalWidth / DOTS_A_SQUARE))
    target.style.setProperty('--tall', String(target.naturalHeight / DOTS_A_SQUARE))
  }
}

/** The places as the game's inventory has them, in squares; each child says its own in `gridArea`.
 *  Flasks and charms, when there are any, go under them. */
export function PiecePlaces(props: {
  belt?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const { belt, children } = props
  return (
    <div className="po-places" data-belt={belt ? '' : undefined}>
      <div onLoadCapture={keepSquares}>
        {children}
        {belt ? <div className="po-belt">{belt}</div> : null}
      </div>
    </div>
  )
}
