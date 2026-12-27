import { useMemo, useRef } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useCheckUp } from '../check-up/use-check-up'
import { usePlannerPlan } from '../build/author-notes'
import { useBeltPlaces } from '../build/belt-places'
import { useShownItems, type ShownItem } from '../build/shown-pieces'
import { useCheckedClass } from '../check-up/check-light'
import { AuthorMark } from '../game-tip/AuthorMark'
import { closeTip } from '../game-tip/tip-store'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { useNewPiece } from '../motion/use-new-piece'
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

type PlaceProps = { slot: ItemSlot; item: ShownItem; focus?: PieceFocus }

function Place({ slot, item, focus }: PlaceProps): React.JSX.Element {
  const { t } = useText()
  const pointedAt = useHighlightNumber(`item:${slot}`)
  const number = item.pointable ? pointedAt : null
  const checked = useCheckedClass(`item:${slot}`)
  const handlers = usePieceHandlers(slot, item, focus)
  const chosen = focus?.slot === slot
  return (
    <button
      type="button"
      data-place={slot}
      className={[
        'slot',
        slot,
        item.rarity ?? 'empty',
        chosen ? 'chosen' : '',
        number === null ? checked : 'lit'
      ]
        .filter(Boolean)
        .join(' ')}
      disabled={item.name === null && !item.tip}
      aria-label={[
        `${item.slotName}: ${item.name ?? item.locked ?? ''}`,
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
        empty={item.name === null}
        words={<span className="slot-name">{item.shortName ?? item.slotName}</span>}
      />
      {item.rarity === 'unique' ? <SymbolLight /> : null}
      {item.noted ? <AuthorMark label={t('authorTip')} /> : null}
      <HighlightMark number={number} />
    </button>
  )
}

function BeltPlace({ slot, item, focus }: PlaceProps): React.JSX.Element {
  const { t } = useText()
  const isPlanner = usePlannerPlan() !== null
  const pointedAt = useHighlightNumber(`item:${slot}`)
  const number = item.pointable ? pointedAt : null
  const checked = useCheckedClass(`item:${slot}`)
  const handlers = usePieceHandlers(slot, item, focus)
  const chosen = focus?.slot === slot
  return (
    <button
      type="button"
      data-place={slot}
      className={[item.rarity ?? 'empty', chosen ? 'chosen' : '', number === null ? checked : 'lit']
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
          empty={item.name === null}
        />
      </i>
      {/* Why it is empty is said once, beside the pieces. */}
      <span>{item.shortName ?? (isPlanner ? item.slotName : item.locked)}</span>
      {item.noted ? <AuthorMark label={t('authorTip')} /> : null}
      <HighlightMark number={number} />
    </button>
  )
}

export function Inventory({ focus }: { focus?: PieceFocus }): React.JSX.Element {
  const { t } = useText()
  const itemIn = useShownItems({ withOwn: true })
  const charmLimit = useCheckUp()?.facts.charms.limit ?? null
  const { slots, charmsLeftOut, maybeMore } = useBeltPlaces(charmLimit)
  const board = useRef<HTMLDivElement>(null)
  const worn = useMemo(
    () => new Map(ITEM_SLOTS.map((slot) => [slot, itemIn(slot).name] as const)),
    [itemIn]
  )
  useNewPiece(board, worn)
  return (
    <div ref={board} className="gear-board">
      <div className="inventory">
        {PLACES.map((slot) => (
          <Place key={slot} slot={slot} item={itemIn(slot)} focus={focus} />
        ))}
      </div>
      <div className="flask-belt">
        {slots.map((slot) => (
          <BeltPlace key={slot} slot={slot} item={itemIn(slot)} focus={focus} />
        ))}
        {charmsLeftOut > 0 ? (
          <small>
            {t(maybeMore ? 'charmsLeftOutMaybe' : 'charmsLeftOut', { n: charmsLeftOut })}
          </small>
        ) : null}
      </div>
    </div>
  )
}
