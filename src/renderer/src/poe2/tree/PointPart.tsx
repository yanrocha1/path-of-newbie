import { HighlightMark } from '../highlight/HighlightMark'
import { useText } from '../i18n/use-text'
import { PointArt } from '../map-room/PointArt'
import { SetMark } from '../system/SetMark'
import { PointHead } from '../system/PointColumn'
import { ListRow, Rows } from '../system/Rows'
import { nameOf } from './draw-names'
import type { TreeLight } from './draw-tree'
import { CLICK_TONE } from './PointClicks'
import type { TreePoint } from './tree-scene'

const ATTRIBUTES = { str: 'strength', dex: 'dexterity', int: 'intelligence' } as const
const ATTRIBUTE_ICONS = {
  str: 'passives/plusstrength',
  dex: 'passives/plusdexterity',
  int: 'passives/plusintelligence'
} as const

/** Where a point lets one choose, what the build chose: the same name as in the Playing tab. */
export function usePointTitle(): (point: TreePoint) => string {
  const { t } = useText()
  return (point) => (point.attribute ? t(ATTRIBUTES[point.attribute]) : nameOf(point))
}

const iconOf = ({ attribute, icon }: TreePoint): string | undefined =>
  attribute ? ATTRIBUTE_ICONS[attribute] : icon

/** The point the column is about, and what it gives. */
export function PointPart(props: {
  point: TreePoint
  above: string
  isNext?: boolean
  /** Its number in the conversation. */
  number?: number | null
  children?: React.ReactNode
}): React.JSX.Element {
  const { point, above, isNext, number = null } = props
  const titleOf = usePointTitle()
  return (
    <section className="mr-part point-card" tabIndex={-1} aria-live="polite">
      <PointHead
        picture={<PointArt big icon={iconOf(point)} />}
        above={above}
        title={titleOf(point)}
        next={isNext}
      />
      {/* The effects are the game's own words, in the game's language. */}
      <ul className="mr-gives">
        {point.node.stats.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
      {number === null ? null : (
        <p className="mr-quiet">
          <HighlightMark number={number} />
        </p>
      )}
      {props.children}
    </section>
  )
}

export type StepTo = { readonly point: TreePoint; readonly steps?: number }

/** Points in a list, each with its set of weapons, or the broken ring of one still to take. */
export function PointRows(props: {
  label: string
  points: readonly StepTo[]
  chosen?: TreePoint | null
  onOpen: (point: TreePoint) => void
  /** Lights on the map the one under the mouse or the keyboard. */
  onSpot: (light: TreeLight | null) => void
}): React.JSX.Element {
  const { t } = useText()
  const titleOf = usePointTitle()
  return (
    <Rows label={props.label}>
      {props.points.map(({ point, steps = 0 }) => (
        <ListRow
          key={point.node.id}
          picture={
            point.set === 1 || point.set === 2 ? (
              <SetMark set={point.set} />
            ) : point.marked ? (
              <i className="mr-has" />
            ) : (
              <i className="mr-missing" />
            )
          }
          title={titleOf(point)}
          aside={steps > 1 ? t('treeSteps', { n: steps }) : undefined}
          chosen={point === props.chosen || undefined}
          onPress={() => props.onOpen(point)}
          onOver={(isOver) => props.onSpot(isOver ? { points: [point], tone: CLICK_TONE } : null)}
        />
      ))}
    </Rows>
  )
}
