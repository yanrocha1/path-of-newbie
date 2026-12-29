import { useMoreBelow } from './use-more-below'
import './map-room.css'

/** A screen that is a map: it fills the window, the title lies over it at the left, the point at the
 *  right and a strip under it. In a narrow place each goes under the other. */
export function MapRoom(props: {
  /** What is over the map: a `ScreenTitle` and what goes with it. */
  words: React.ReactNode
  map: React.ReactNode
  /** The column: what is read, which scrolls, and what stays at its foot. */
  side?: React.ReactNode
  sideFoot?: React.ReactNode
  /** The strip under the map. */
  foot?: React.ReactNode
  /** Behind the map. */
  picture?: React.ReactNode
  /** The strip has more than words in it, and is taller. */
  tallFoot?: boolean
}): React.JSX.Element {
  return (
    <div className="mr-room" data-tall-foot={props.tallFoot || undefined}>
      <div className="mr-size">
        <div className="mr-page">
          <div className="mr-place">
            {props.picture}
            {props.map}
            <i className="mr-shade" aria-hidden="true" />
            {/* Where the map has nothing over it: map-room/use-free.ts reads it. */}
            <i className="mr-free" aria-hidden="true" />
          </div>
          <div className="mr-words">{props.words}</div>
          {props.side ? <Side foot={props.sideFoot}>{props.side}</Side> : null}
          {props.foot ? <div className="mr-foot">{props.foot}</div> : null}
        </div>
      </div>
    </div>
  )
}

function Side(props: { foot: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  const read = useMoreBelow()
  return (
    <section className="mr-side">
      <div className="mr-read" ref={read}>
        {props.children}
      </div>
      {props.foot ? <div className="mr-side-foot">{props.foot}</div> : null}
    </section>
  )
}
