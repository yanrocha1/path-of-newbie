import { useRef, type ReactNode } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import { useBuild } from '../build/current-build'
import type { GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { useText } from '../i18n/use-text'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER, SHORT } from '../motion/use-opens'
import { PieceFigure } from '../shell/PieceFigure'
import { isEmpty } from './Inventory'
import { ToChangeMark } from './ToChangeMark'
import '../styles/poe2-focus.css'

const NUMBERS = /([+−-]?\d+(?:[.,]\d+)*%?)/

/** The game's own words, with the numbers easy to find. */
function Line({ text }: { text: string }): React.JSX.Element {
  return (
    <p>
      {text.split(NUMBERS).map((part, index) => (index % 2 ? <b key={index}>{part}</b> : part))}
    </p>
  )
}

function Lines(props: { title?: string; lines: readonly string[] }): React.JSX.Element | null {
  return props.lines.length === 0 ? null : (
    <div className="piece-lines">
      {props.title ? <h4>{props.title}</h4> : null}
      {props.lines.map((line, index) => (
        <Line key={index} text={line} />
      ))}
    </div>
  )
}

/** Everything known of one piece, under whose it is. `children`: what the engine measured of it. */
function PieceCard(props: {
  slot: ItemSlot
  item: ShownItem
  /** Null in the example, which is of nobody. */
  whose: GearOf | null
  isToChange?: boolean
  children?: ReactNode
}): React.JSX.Element {
  const { slot, item, whose, isToChange } = props
  const { t } = useText()
  const isPlanner = useBuild((state) => state.build?.source.kind === 'planner')
  const piece = useRef<HTMLElement>(null)
  useMoveOnChange(piece, `${item.slotName} ${item.name}`, ANOTHER, SHORT)
  const { parts, name, wanted } = item
  const author = (item.author ?? []).flatMap((text) => text.split('\n'))
  const hasLines = item.lines.length + parts.runes.length > 0
  const isOwn = whose === 'own'
  return (
    <section
      ref={piece}
      className={`piece ${item.rarity ?? (wanted ? 'wanted' : 'nothing')}`}
      data-whose={whose ?? undefined}
      aria-live="polite"
    >
      <h3>
        <span>{whose ? t(isOwn ? 'gearYours' : 'gearAsked') : item.slotName}</span>
        {isToChange ? (
          <small>
            <ToChangeMark label={t('gearNotYet')} />
            {t('gearToChange')}
          </small>
        ) : null}
      </h3>
      <header>
        <div className="piece-case">
          <PieceFigure
            slot={slot}
            image={item.image}
            picture={item.picture}
            kind={item.kind}
            empty={isEmpty(item)}
          />
        </div>
        <div>
          <h2>
            {name ?? wanted ?? t(isOwn ? 'gearUnknown' : isPlanner ? 'gearUnsaid' : 'gearNone')}
          </h2>
          <small className="piece-facts">
            {(name === null ? [item.slotName] : item.facts).map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </small>
        </div>
      </header>
      {props.children}
      <Lines title={t('runes')} lines={[...parts.runes, ...parts.runeLines]} />
      <Lines title={t('ofTheBase')} lines={parts.base} />
      <Lines title={t('ownBonuses')} lines={parts.own} />
      {name === null ? (
        <>
          {isOwn ? <p className="muted">{item.locked}</p> : null}
          <Lines title={t('authorTip')} lines={author.filter((line) => line !== wanted)} />
        </>
      ) : hasLines ? null : (
        <p className="muted">{t(isOwn ? 'gearNoLines' : 'noModifiers')}</p>
      )}
    </section>
  )
}

/** The chosen place on both sides: the person's piece and the one the build asks for, each with its own
 *  lines. The person's is only there once they copied any. */
export function PieceInFocus(props: {
  slot: ItemSlot | null
  gear: GearView
  isExample: boolean
  children?: ReactNode
}): React.JSX.Element {
  const { slot, gear, isExample } = props
  const { t } = useText()
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  if (!slot) {
    return (
      <section className="piece nothing">
        <p className="muted">{t('noPieces')}</p>
      </section>
    )
  }
  return (
    <div className="both-pieces">
      {gear.hasOwn ? (
        <PieceCard
          slot={slot}
          item={ownIn(slot)}
          whose="own"
          isToChange={gear.toChange.has(slot)}
        />
      ) : null}
      <PieceCard slot={slot} item={goalIn(slot)} whose={isExample ? null : 'goal'}>
        {props.children}
      </PieceCard>
    </div>
  )
}
