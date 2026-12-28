import './common.css'
import './path.css'

/** Where a painting goes, behind the words of a screen. Until there is one it takes the place and
 *  shows nothing: the screen is made around it, so the painting comes in without moving anything. */
export function PicturePlace(props: {
  /** Which side the painting holds; the other side fades into the ground, for the words. */
  side: 'right' | 'below' | 'all'
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="po-picture" data-side={props.side} aria-hidden="true">
      {props.children}
    </div>
  )
}
