import { useMemo, useRef } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { isBothHands } from '../../../../shared/poe2/live'
import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import { useBeltPlaces } from '../build/belt-places'
import type { GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { useCheckedClass } from '../check-up/check-light'
import { useCheckUp } from '../check-up/use-check-up'
import { AuthorMark } from '../game-tip/AuthorMark'
import { closeTip } from '../game-tip/tip-store'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { useNewPiece } from '../motion/use-new-piece'
import { Icon } from '../shell/Icon'
import { SymbolLight } from '../shell/LivingIcon'
import { PieceFigure } from '../shell/PieceFigure'
import { PiecePlaces } from '../system/PiecePlaces'

/** The piece being compared beside the board; pressing another one brings it there. */
export type PieceFocus = {
  slot: ItemSlot | null
  onFocus: (slot: ItemSlot) => void
}

const PLACES = [
  'weapon',
  'helmet',
  'amulet',
  'offhand',
  'body',
  'ring1',
  'gloves',
  'belt',
  'ring2',
  'boots'
] as const satisfies readonly ItemSlot[]
export const BELT = ITEM_SLOTS.filter((slot) => /Flask|charm/.test(slot))

/** `swap`: the person's, and the build asks for another. `new` and `have`: of the build. */
export type PieceState = 'swap' | 'new' | 'have'
const MARK = {
  swap: { icon: 'change', word: 'sysSwapWord', said: 'gearNotYet' },
  new: { icon: 'new', word: 'sysNewWord', said: 'sysNew' },
  have: { icon: 'accept', word: 'sysHaveWord', said: 'sysHave' }
} as const

/** Only an empty place: a piece has the game's hint. */
function hintOf(item: ShownItem): string | undefined {
  return item.name === null && !item.tip ? `${item.slotName}: ${item.locked ?? ''}` : undefined
}

/** Without a kind the drawing would be of something nobody asked for. */
export const isEmpty = (item: Pick<ShownItem, 'name' | 'wanted' | 'kind'>): boolean =>
  item.name === null && !(item.wanted && item.kind)

function Place(props: {
  slot: ItemSlot
  item: ShownItem
  isOwn: boolean
  state: PieceState | undefined
  /** The weapon in the other hand takes both. */
  isTaken: boolean
  focus?: PieceFocus
}): React.JSX.Element {
  const { slot, item, isOwn, state, isTaken, focus } = props
  const { t } = useText()
  const pointedAt = useHighlightNumber(`item:${slot}`)
  const number = item.pointable && !isOwn ? pointedAt : null
  const lit = useCheckedClass(`item:${slot}`)
  // The check-up speaks of the build.
  const checked = isOwn ? '' : lit
  const anchor = useTipAnchor(item.tip, {
    onClick: () => focus?.onFocus(slot)
  })
  const mark = state && MARK[state]
  const isChosen = focus?.slot === slot
  return (
    <button
      type="button"
      data-place={slot}
      data-state={state}
      data-words={mark ? '' : undefined}
      data-empty={item.name === null ? '' : undefined}
      data-taken={isTaken || undefined}
      className={`po-piece ${number === null ? checked : 'lit'}`.trim()}
      style={BELT.includes(slot) ? undefined : { gridArea: slot }}
      disabled={item.name === null && !item.tip}
      aria-label={[
        `${item.slotName}: ${item.name ?? item.wanted ?? item.locked ?? ''}`,
        ...(mark ? [t(mark.said)] : []),
        ...(item.noted ? [t('authorTip')] : []),
        ...(number === null ? [] : [t('inConversation', { n: number })])
      ].join(', ')}
      aria-pressed={focus ? isChosen : undefined}
      title={hintOf(item)}
      data-gesture={item.rarity === 'unique' ? 'unique' : undefined}
      {...anchor}
      // What it says at length is beside the board: its hint would cover the answer.
      onClick={(event) => {
        if (focus) {
          focus.onFocus(slot)
          closeTip()
        } else {
          anchor.onClick?.(event)
        }
      }}
    >
      <PieceFigure
        slot={slot}
        image={item.image}
        picture={item.picture}
        kind={item.kind}
        empty={isEmpty(item)}
        words={
          item.name === null && !item.wanted ? null : (
            <span className="bd-piece-name">{item.shortName ?? item.wanted}</span>
          )
        }
      />
      {item.rarity === 'unique' ? <SymbolLight /> : null}
      {mark ? (
        <span className="po-piece-mark">
          <Icon name={mark.icon} inherit size={14} />
          <b>{t(mark.word)}</b>
        </span>
      ) : null}
      {item.noted && !item.wanted ? <AuthorMark label={t('authorTip')} /> : null}
      <HighlightMark number={number} />
    </button>
  )
}

type BoardProps = {
  whose: GearOf
  itemIn: (slot: ItemSlot) => ShownItem
  belt: readonly ItemSlot[]
  stateIn: (slot: ItemSlot) => PieceState | undefined
  note?: string | null
  focus?: PieceFocus
}

function Board(props: BoardProps): React.JSX.Element {
  const { t } = useText()
  const { itemIn, focus, whose, stateIn, note } = props
  const board = useRef<HTMLDivElement>(null)
  const worn = useMemo(
    () => new Map(ITEM_SLOTS.map((slot) => [slot, itemIn(slot).name] as const)),
    [itemIn]
  )
  useNewPiece(board, worn)
  const other = itemIn('offhand')
  const isTaken = isEmpty(other) && isBothHands(itemIn('weapon').kind)
  const place = (slot: ItemSlot): React.JSX.Element => (
    <Place
      key={slot}
      slot={slot}
      item={isTaken && slot === 'offhand' ? { ...other, locked: t('gearHandTaken') } : itemIn(slot)}
      isTaken={isTaken && slot === 'offhand'}
      isOwn={whose === 'own'}
      state={stateIn(slot)}
      focus={focus}
    />
  )
  // A place of the belt with nothing in it asks for nothing.
  const belt = props.belt.filter((slot) => itemIn(slot).name !== null || itemIn(slot).noted)
  return (
    <div
      ref={board}
      className="po-board bd-pieces"
      data-whose={whose}
      role="group"
      aria-label={t(whose === 'own' ? 'gearOwn' : 'gearGoal')}
    >
      <PiecePlaces belt={belt.length > 0 ? belt.map(place) : null}>{PLACES.map(place)}</PiecePlaces>
      {note ? <small>{note}</small> : null}
    </div>
  )
}

const NONE = (): undefined => undefined

/** The pieces the build asks for. */
export function Inventory(props: {
  gear?: GearView
  focus?: PieceFocus
  stateIn?: BoardProps['stateIn']
}): React.JSX.Element {
  const { t } = useText()
  const itemIn = useGoalItems({ weaponSet: props.gear?.weaponSet })
  const charmLimit = useCheckUp()?.facts.charms.limit ?? null
  const { slots, charmsLeftOut, maybeMore } = useBeltPlaces(charmLimit)
  const left = t(maybeMore ? 'charmsLeftOutMaybe' : 'charmsLeftOut', { n: charmsLeftOut })
  return (
    <Board
      whose="goal"
      itemIn={itemIn}
      belt={slots}
      stateIn={props.stateIn ?? NONE}
      note={charmsLeftOut > 0 ? left : null}
      focus={props.focus}
    />
  )
}

/** The pieces the person wears, of those they copied in the game. */
export function OwnInventory(props: {
  gear: GearView
  focus?: PieceFocus
  stateIn: BoardProps['stateIn']
}): React.JSX.Element {
  const itemIn = useOwnItems(props.gear.weaponSet)
  return (
    <Board whose="own" itemIn={itemIn} belt={BELT} stateIn={props.stateIn} focus={props.focus} />
  )
}
