import type { ReactNode } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useBuild } from '../build/current-build'
import type { GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { useMoreBelow } from '../map-room/use-more-below'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER, SHORT } from '../motion/use-opens'
import { PieceFigure } from '../shell/PieceFigure'
import { CompareLines } from '../system/Compare'
import { Leather } from '../system/Leather'
import { useNumbersWith } from '../live/numbers-with-piece'
import { changesOfBuild } from './changes-of-build'
import { compareLines } from './compare-lines'
import { isEmpty } from './Inventory'

/** One of the two pieces, tall over the leather, with all the game says of it in its hint. */
function Tall(props: {
  slot: ItemSlot
  item: ShownItem
  from: string
  /** In words, for a place without a piece. */
  none: string
  isNew?: boolean
}): React.JSX.Element {
  const { slot, item, from, none, isNew } = props
  const tip = useTipPiece(item.tip)
  return (
    <figure>
      <div
        className="po-piece"
        data-size="tall"
        data-state={isNew ? 'new' : undefined}
        data-empty={item.name === null ? '' : undefined}
        aria-label={item.name ?? none}
        {...tip}
      >
        <PieceFigure
          slot={slot}
          image={item.image}
          picture={item.picture}
          kind={item.kind}
          empty={isEmpty(item)}
        />
      </div>
      <figcaption>
        {from}
        <b>{item.name ?? item.wanted ?? none}</b>
      </figcaption>
    </figure>
  )
}

function Lines(props: { title?: string; lines: readonly string[] }): React.JSX.Element | null {
  return props.lines.length === 0 ? null : (
    <div className="bd-lines">
      {props.title ? <h3>{props.title}</h3> : null}
      {props.lines.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
    </div>
  )
}

const linesOf = ({ parts }: ShownItem): readonly string[] => [
  ...parts.own,
  ...parts.base,
  ...parts.runeLines
]

/** The chosen place on both sides: the person's piece and the one the build asks for, and what
 *  changes from one to the other. The person's is only there once they copied any. */
export function PieceInFocus(props: {
  slot: ItemSlot | null
  gear: GearView
  isExample: boolean
  /** What to look for is open: it takes the place of the lines. */
  isAsking: boolean
  children?: ReactNode
}): React.JSX.Element {
  const { slot, gear, isExample, isAsking } = props
  const texts = useText()
  const { t } = texts
  const isPlanner = useBuild((state) => state.build?.source.kind === 'planner')
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  const itemSetId = useBuild((state) => state.selection?.itemSetId)
  const measured = useNumbersWith(
    slot && itemSetId && gear.hasOwn && gear.toChange.has(slot)
      ? { slot, weaponSet: gear.weaponSet, itemSetId }
      : null
  )
  const inside = useMoreBelow(`${slot} ${gear.weaponSet} ${measured !== null} ${isAsking}`)
  useMoveOnChange(inside, `${slot} ${gear.weaponSet}`, ANOTHER, SHORT)
  if (!slot) {
    return (
      <Leather className="bd-compare" label={t('noPieces')}>
        <p>{t('noPieces')}</p>
      </Leather>
    )
  }
  const goal = goalIn(slot)
  const own = gear.hasOwn ? ownIn(slot) : null
  const isSame = own?.name != null && !gear.toChange.has(slot)
  const author = (goal.author ?? [])
    .flatMap((text) => text.split('\n'))
    .filter((line) => line !== goal.wanted)
  const ownLines = own ? linesOf(own) : []
  const goalLines = linesOf(goal)
  const ofBuild = measured ? changesOfBuild(measured.now.stats, measured.withIt.stats, texts) : []
  // A list with nothing in it would read as a piece that gives nothing.
  const isKnown = ownLines.length > 0 && goalLines.length > 0
  const noGoal = t(isPlanner ? 'gearUnsaid' : 'gearNone')
  return (
    <Leather className="bd-compare" label={goal.slotName}>
      <div ref={inside} className="bd-compare-inside" aria-live="polite">
        <div className="po-side-by-side" data-one={own ? undefined : ''}>
          {own ? <Tall slot={slot} item={own} from={t('gearOwn')} none={t('gearUnknown')} /> : null}
          <Tall
            slot={slot}
            item={goal}
            from={isExample ? goal.slotName : t('gearGoalShort')}
            none={noGoal}
            isNew={own !== null && !isSame}
          />
          {isAsking ? null : isKnown ? (
            <CompareLines
              stacked
              label={goal.slotName}
              lines={[
                ...ofBuild,
                ...compareLines(ownLines, goalLines, {
                  has: t('buildHas'),
                  hasNot: t('buildHasNot')
                })
              ]}
            />
          ) : (
            <div className="bd-known">
              {own?.name === null && own.locked ? <p>{own.locked}</p> : null}
              {own?.name && ownLines.length === 0 ? <p>{t('gearNoLines')}</p> : null}
              {goal.name !== null && goalLines.length === 0 ? <p>{t('noModifiers')}</p> : null}
              <Lines
                title={own ? t(goalLines.length > 0 ? 'gearGoalShort' : 'gearOwn') : undefined}
                lines={goalLines.length > 0 ? goalLines : ownLines}
              />
            </div>
          )}
        </div>
        {isAsking ? null : <Lines title={t('runes')} lines={goal.parts.runes} />}
        {isAsking || goal.name !== null ? null : <Lines title={t('authorTip')} lines={author} />}
      </div>
      <footer>
        {props.children}
        <p>{t('buildPressAnother')}</p>
      </footer>
    </Leather>
  )
}
