import { Engraving } from './Engraving'
import './common.css'
import './pieces.css'

/** The ground of a whole board of pieces, title and all: leather with one engraving behind
 *  everything. For what the build asks for (`goal`) there is no leather yet: only the drawing on
 *  the dark, inside a dashed line. The two must never be taken for one another. */
export function Leather(props: {
  goal?: boolean
  label?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="po-leather" data-goal={props.goal || undefined} aria-label={props.label}>
      <Engraving />
      {props.children}
    </section>
  )
}
