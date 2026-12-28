import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import forge from '../assets/paintings/forge.webp'
import { Engraving } from '../system/Engraving'
import { Leather } from '../system/Leather'
import { Change, type Turn } from '../system/Numbers'
import { PicturePlace } from '../system/PicturePlace'
import { Rows } from '../system/Rows'
import { ScreenTitle } from '../system/ScreenTitle'
import type { GainWords } from './improve-words'
import './improve-look.css'

/** Drawn upright by the game, and long: they lie across the medallion. */
const LONG: ReadonlySet<ItemKind> = new Set([
  'wand',
  'staff',
  'quarterstaff',
  'sceptre',
  'sword',
  'twoHandSword',
  'axe',
  'twoHandAxe',
  'mace',
  'twoHandMace',
  'spear',
  'flail',
  'dagger',
  'claw'
])

export type TableLine = {
  name: string
  now: string
  after: string
  turn?: Turn
}

/** Two columns of numbers: how it is, and what to look for or how it gets. */
export function SideTable(props: {
  title: string
  heads: readonly [string, string]
  lines: readonly TableLine[]
}): React.JSX.Element | null {
  const { title, heads, lines } = props
  return lines.length === 0 ? null : (
    <section className="im-look">
      <h2>{title}</h2>
      <table aria-label={title}>
        <thead>
          <tr>
            <td />
            <th scope="col">{heads[0]}</th>
            <th scope="col">{heads[1]}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ name, now, after, turn }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{now}</td>
              <td>{turn ? <Change turn={turn}>{after}</Change> : <b>{after}</b>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function Gain({ of }: { of: GainWords }): React.JSX.Element {
  return (
    <p className="im-gain">
      <span>{of.name}</span>
      <Change turn="better" big>
        {of.value}
      </Change>
      {of.detail ? <small>{of.detail}</small> : null}
    </p>
  )
}

/** One big thing at a time over the forge, with its piece on the medallion, and the others in the
 *  corner. */
export function Showcase(props: {
  above?: string
  title: string
  ember?: string
  text?: string
  figure?: { drawing: React.ReactNode; kind: ItemKind | null }
  /** Its number, what to look for and the buttons. */
  children?: React.ReactNode
  rest?: { title: string; note?: string | null; rows: React.ReactNode }
  menu?: React.ReactNode
}): React.JSX.Element {
  const { above, title, ember, text, figure, children, rest, menu } = props
  return (
    <div className="im">
      <PicturePlace side="all">
        <img className="im-forge" src={forge} alt="" />
      </PicturePlace>
      <div className="im-place" aria-hidden="true">
        <Engraving />
        {figure ? (
          <div
            className="im-piece"
            data-long={(figure.kind && LONG.has(figure.kind)) || undefined}
            data-kind={figure.kind ?? undefined}
          >
            {figure.drawing}
          </div>
        ) : null}
      </div>
      <div className="im-next" aria-live="polite">
        <ScreenTitle above={above} title={title} ember={ember}>
          {text ? <p>{text}</p> : null}
        </ScreenTitle>
        {children}
      </div>
      {menu ? <div className="im-menu">{menu}</div> : null}
      {rest ? (
        <Leather className="im-rest" label={rest.title}>
          <h2>{rest.title}</h2>
          {rest.note ? <p role="status">{rest.note}</p> : null}
          <div className="im-rows">
            <Rows label={rest.title}>{rest.rows}</Rows>
          </div>
        </Leather>
      ) : null}
    </div>
  )
}
