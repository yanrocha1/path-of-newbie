import { useMemo, useRef } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import { useCheckUp } from '../check-up/use-check-up'
import { usePlannerPlan } from '../build/author-notes'
import { useBeltPlaces } from '../build/belt-places'
import type { GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { useCheckedClass } from '../check-up/check-light'
import { AuthorMark } from '../game-tip/AuthorMark'
import { closeTip } from '../game-tip/tip-store'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { useNewPiece } from '../motion/use-new-piece'
import { ToChangeMark } from './ToChangeMark'
import { SymbolLight } from '../shell/LivingIcon'
import { PieceFigure } from '../shell/PieceFigure'
import '../styles/poe2-gear.css'

/** With one, pressing or pointing at a piece brings it there instead of opening a window. */
export type PieceFocus = {
  slot: ItemSlot | null
  onFocus: (slot: ItemSlot) => void
  /** Pressed, when there is more to say of it than its hint, which would cover the answer. */
  onOpen?: (slot: ItemSlot) => void
}

/** Crossing a piece on the way to another place is not pointing at it. */
const POINTING_MS = 140

/** In the game's own arrangement, with no figure in the middle. */
const PLACES = [
  'weapon',
  'helmet',
  'amulet',
  'offhand',
  'ring1',
  'body',
  'ring2',
  'gloves',
  'belt',
  'boots'
] as const satisfies readonly ItemSlot[]

function usePieceHandlers(
  slot: ItemSlot,
  item: ShownItem,
  focus?: PieceFocus
): React.HTMLAttributes<HTMLElement> {
  const wait = useRef(0)
  const choose = (): void => focus?.onFocus(slot)
  const tip = useTipAnchor(item.tip, { onClick: choose, onFocus: choose })
  if (!focus) {
    return tip
  }
  const { onOpen } = focus
  return {
    ...tip,
    ...(onOpen && {
      onClick: () => {
        closeTip()
        onOpen(slot)
      }
    }),
    onPointerEnter: (event) => {
      if (event.pointerType === 'mouse') {
        window.clearTimeout(wait.current)
        wait.current = window.setTimeout(choose, POINTING_MS)
      }
    },
    onPointerLeave: () => window.clearTimeout(wait.current)
  }
}

/** Only an empty place: a piece has the game's hint. */
function hintOf(item: ShownItem): string | undefined {
  return item.name === null && !item.tip ? `${item.slotName}: ${item.locked ?? ''}` : undefined
}

const lookOf = (item: ShownItem): string => item.rarity ?? (item.wanted ? 'wanted' : 'empty')

/** Without a kind the drawing would be of something nobody asked for. */
export const isEmpty = (item: Pick<ShownItem, 'name' | 'wanted' | 'kind'>): boolean =>
  item.name === null && !(item.wanted && item.kind)

type PlaceProps = {
  slot: ItemSlot
  item: ShownItem
  isOwn: boolean
  /** The person's piece here is not yet the one the build names. */
  isToChange: boolean
  focus?: PieceFocus
}

function Place({ slot, item, isOwn, isToChange, focus }: PlaceProps): React.JSX.Element {
  const { t } = useText()
  const pointedAt = useHighlightNumber(`item:${slot}`)
  const number = item.pointable ? pointedAt : null
  const lit = useCheckedClass(`item:${slot}`)
  // The check-up speaks of the build.
  const checked = isOwn ? '' : lit
  const handlers = usePieceHandlers(slot, item, focus)
  const chosen = focus?.slot === slot
  return (
    <button
      type="button"
      data-place={slot}
      className={[
        'slot',
        slot,
        lookOf(item),
        chosen ? 'chosen' : '',
        number === null ? checked : 'lit'
      ]
        .filter(Boolean)
        .join(' ')}
      disabled={item.name === null && !item.tip}
      aria-label={[
        `${item.slotName}: ${item.name ?? item.wanted ?? item.locked ?? ''}`,
        ...(isToChange ? [t('gearNotYet')] : []),
        ...(item.noted ? [t('authorTip')] : []),
        ...(number === null ? [] : [t('inConversation', { n: number })])
      ].join(', ')}
      aria-pressed={focus ? chosen : undefined}
      title={hintOf(item)}
      data-gesture={item.rarity === 'unique' ? 'unique' : undefined}
      {...handlers}
    >
      <PieceFigure
        slot={slot}
        image={item.image}
        picture={item.picture}
        kind={item.kind}
        empty={isEmpty(item)}
        words={<span className="slot-name">{item.shortName ?? item.wanted ?? item.slotName}</span>}
      />
      {item.rarity === 'unique' ? <SymbolLight /> : null}
      {isToChange ? <ToChangeMark label={t('gearNotYet')} /> : null}
      {item.noted && !item.wanted ? <AuthorMark label={t('authorTip')} /> : null}
      <HighlightMark number={number} />
    </button>
  )
}

function BeltPlace({ slot, item, isOwn, isToChange, focus }: PlaceProps): React.JSX.Element {
  const { t } = useText()
  const isPlanner = usePlannerPlan() !== null
  const pointedAt = useHighlightNumber(`item:${slot}`)
  const number = item.pointable ? pointedAt : null
  const lit = useCheckedClass(`item:${slot}`)
  // The check-up speaks of the build.
  const checked = isOwn ? '' : lit
  const handlers = usePieceHandlers(slot, item, focus)
  const chosen = focus?.slot === slot
  return (
    <button
      type="button"
      data-place={slot}
      className={[lookOf(item), chosen ? 'chosen' : '', number === null ? checked : 'lit']
        .filter(Boolean)
        .join(' ')}
      aria-pressed={focus ? chosen : undefined}
      disabled={item.name === null && !item.tip}
      title={hintOf(item)}
      {...handlers}
    >
      <i>
        <PieceFigure
          image={null}
          picture={item.picture}
          slot={slot}
          kind={item.kind}
          empty={isEmpty(item)}
        />
      </i>
      {/* Why it is empty is said once, beside the pieces. */}
      <span>
        {item.shortName ?? item.wanted ?? (isPlanner || isOwn ? item.slotName : item.locked)}
      </span>
      {isToChange ? <ToChangeMark label={t('gearNotYet')} /> : null}
      {item.noted && !item.wanted ? <AuthorMark label={t('authorTip')} /> : null}
      <HighlightMark number={number} />
    </button>
  )
}

type BoardProps = { itemIn: (slot: ItemSlot) => ShownItem; focus?: PieceFocus }

const NONE: GearView['toChange'] = new Set()

function Board(
  props: BoardProps & {
    whose: GearOf
    belt: readonly ItemSlot[]
    toChange: GearView['toChange']
    note?: string | null
  }
): React.JSX.Element {
  const { t } = useText()
  const { itemIn, focus, whose, belt, toChange, note } = props
  const board = useRef<HTMLDivElement>(null)
  const worn = useMemo(
    () => new Map(ITEM_SLOTS.map((slot) => [slot, itemIn(slot).name] as const)),
    [itemIn]
  )
  useNewPiece(board, worn)
  const place = (slot: ItemSlot): PlaceProps => ({
    slot,
    item: itemIn(slot),
    isOwn: whose === 'own',
    isToChange: toChange.has(slot),
    focus
  })
  return (
    <div
      ref={board}
      className="gear-board"
      data-whose={whose}
      role="group"
      aria-label={t(whose === 'own' ? 'gearOwn' : 'gearGoal')}
    >
      <div className="inventory">
        {PLACES.map((slot) => (
          <Place key={slot} {...place(slot)} />
        ))}
      </div>
      <div className="flask-belt">
        {belt.map((slot) => (
          <BeltPlace key={slot} {...place(slot)} />
        ))}
        {note ? <small>{note}</small> : null}
      </div>
    </div>
  )
}

/** The pieces the build asks for. */
export function Inventory(props: {
  gear?: GearView
  focus?: PieceFocus
  /** Marks the places where the person has another piece. */
  isMarked?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { gear, focus, isMarked = false } = props
  const itemIn = useGoalItems({ weaponSet: gear?.weaponSet })
  const charmLimit = useCheckUp()?.facts.charms.limit ?? null
  const { slots, charmsLeftOut, maybeMore } = useBeltPlaces(charmLimit)
  const left = t(maybeMore ? 'charmsLeftOutMaybe' : 'charmsLeftOut', { n: charmsLeftOut })
  return (
    <Board
      whose="goal"
      itemIn={itemIn}
      belt={slots}
      toChange={(isMarked && gear?.toChange) || NONE}
      note={charmsLeftOut > 0 ? left : null}
      focus={focus}
    />
  )
}

/** The pieces the person wears, of those they copied in the game. */
export function OwnInventory(props: { gear: GearView; focus?: PieceFocus }): React.JSX.Element {
  const { gear, focus } = props
  const itemIn = useOwnItems(gear.weaponSet)
  const { slots } = useBeltPlaces(useCheckUp()?.facts.charms.limit ?? null)
  const belt = ITEM_SLOTS.filter(
    (slot) => /Flask|charm/.test(slot) && (slots.includes(slot) || itemIn(slot).name !== null)
  )
  return <Board whose="own" itemIn={itemIn} belt={belt} toChange={gear.toChange} focus={focus} />
}
