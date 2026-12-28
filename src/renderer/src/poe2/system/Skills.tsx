import { tipThatOpens, type PointedAt } from './PieceFrame'
import './common.css'
import './skills.css'

type GemProps = {
  name: string
  /** `GemStone`, of ../shell: the drawing of this very gem. */
  picture: React.ReactNode
  /** What `useTipPiece` gives: the hint opens with the mouse, the keyboard and a touch. */
  tip?: PointedAt['tip']
}

/** The drawing of a gem and its name. */
export function Gem({ name, picture, tip }: GemProps): React.JSX.Element {
  return (
    <span className="po-gem" {...tipThatOpens(tip)}>
      {picture}
      <span>{name}</span>
    </span>
  )
}

/** A skill, with its supports under it, each with its own drawing. Goes inside a `Skills`. */
export function Skill(props: {
  children: React.ReactNode
  supports: readonly { key: string; gem: React.ReactNode }[]
}): React.JSX.Element {
  return (
    <li>
      {props.children}
      {props.supports.length > 0 ? (
        <ul>
          {props.supports.map(({ key, gem }) => (
            <li key={key}>{gem}</li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

/** The main skills side by side, the first to raise first; three fit in a row. */
export function Skills(props: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <ul className="po-skills" aria-label={props.label}>
      {props.children}
    </ul>
  )
}
