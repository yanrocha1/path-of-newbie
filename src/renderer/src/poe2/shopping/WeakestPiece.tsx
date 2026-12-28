import { useState } from 'react'
import { ITEM_SLOTS, type ItemSlot, type StatId } from '../../../../shared/poe2/highlight-targets'
import { ownPieceIn } from '../../../../shared/poe2/live'
import type { Poe2WishesOfPiece } from '../../../../shared/poe2/engine'
import { shownNumbers } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { useGearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { openTrade } from '../browser/open-trade'
import { askInConversation } from '../chat/ask-in-conversation'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { useOwnMeasuring } from '../live/own-numbers-store'
import { turnCopyOn } from '../live/play-beside'
import { useOwnPieces } from '../live/own-pieces-store'
import { isEmpty } from '../screens/Inventory'
import { openTab } from '../shell/shell-place'
import { PieceFigure } from '../shell/PieceFigure'
import { Button } from '../system/Button'
import { Change } from '../system/Numbers'
import { PieceFrame } from '../system/PieceFrame'
import { ListRow } from '../system/Rows'
import { emberOf } from '../system/Titled'
import { useCanAskWishes, useWishesOf } from '../wishes/use-piece-wishes'
import { worthOf } from './improve-order'
import { gainWords, lookLines, swapTitle, thePiece, type GainWords } from './improve-words'
import { Gain, Showcase, SideTable } from './Showcase'

const figureOf = (slot: ItemSlot, item: ShownItem): React.JSX.Element => (
  <PieceFigure
    slot={slot}
    image={item.image}
    picture={item.picture}
    kind={item.kind}
    empty={isEmpty(item)}
  />
)
const linesOf = ({ parts }: ShownItem): readonly string[] => [
  ...parts.own,
  ...parts.base,
  ...parts.runeLines
]

type Candidate = {
  readonly slot: ItemSlot
  readonly own: ShownItem
  readonly goal: ShownItem
  readonly wishes: Poe2WishesOfPiece['wishes']
  readonly gain: GainWords | null
  readonly isRead: boolean
}

/** Every worn piece the build would change, the one that gives the most first: by the engine's own
 *  measure, never by the AI's. */
function useCandidates(): { all: readonly Candidate[]; isReading: boolean; hasOwn: boolean } {
  const texts = useText()
  const words = useGameWords()
  const gear = useGearView()
  const inHand = useBuild(({ selection }) => selection?.weaponSet)
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  const canAsk = useCanAskWishes()
  const slots = ITEM_SLOTS.filter((slot) => gear.toChange.has(slot))
  // The engine measures with the weapons in hand, and would answer about the other ones.
  const isAsked = (slot: ItemSlot): boolean =>
    canAsk && ((slot !== 'weapon' && slot !== 'offhand') || inHand === gear.weaponSet)
  const { read, isReading } = useWishesOf(slots.filter(isAsked))
  const { numbers, last } = useOwnMeasuring(slots.length > 0)
  const known = numbers?.status === 'calculated' ? numbers : last
  const own: Partial<Record<StatId, number>> = known ? shownNumbers(known.stats) : {}
  const today = own.life === undefined ? null : { life: own.life, shield: own.shield ?? 0 }
  const all = slots.map((slot, at) => {
    const said = read.get(slot)
    const wishes = typeof said === 'object' ? said.wishes : []
    const [first] = wishes
    return {
      slot,
      own: ownIn(slot),
      goal: goalIn(slot),
      wishes,
      gain: first ? gainWords(first.gain, texts, words, own) : null,
      isRead: said !== undefined || !isReading,
      // Without a measure they stay in the order of the places.
      worth: first ? worthOf(first.gain, today) : -at
    }
  })
  return {
    // While it measures nothing changes place under the person's hand.
    all: isReading ? all : all.toSorted((a, b) => b.worth - a.worth),
    isReading,
    hasOwn: gear.hasOwn
  }
}

function Row({ of, onPress }: { of: Candidate; onPress: () => void }): React.JSX.Element {
  const { t } = useText()
  const { slot, own, gain, isRead } = of
  return (
    <ListRow
      picture={
        <PieceFrame name={own.name ?? own.slotName} picture={figureOf(slot, own)} size="small" />
      }
      title={own.slotName}
      text={gain?.why ?? t(isRead ? 'improveAskedShort' : 'improveMeasuring')}
      aside={gain ? <Change turn="better">{gain.short}</Change> : null}
      waiting={!isRead}
      onPress={onPress}
    />
  )
}

function Look({ of }: { of: Candidate }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const words = useGameWords()
  const { slot, own, goal, wishes, gain } = of
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  const gear = useGearView()
  const base = ownPieceIn(worn, gear.weaponSet, slot)?.base
  const asked =
    gain === null
      ? [{ lines: linesOf(goal), instead: null, better: false }]
      : wishes.map((wish) => ({
          ...wish,
          lines: words.lines(wish.lines),
          instead: wish.instead === null ? null : (words.lines([wish.instead])[0] ?? null)
        }))
  const lines = lookLines(asked, linesOf(own), texts)
  return (
    <SideTable
      title={t('improveLook')}
      heads={[t('improveLookNow'), t('improveLookFor')]}
      lines={[
        // The gain was measured on the same base.
        ...(base && gain ? [{ name: t('improveBase'), now: base, after: t('improveSame') }] : []),
        ...lines.map(({ name, now, wanted }) => ({ name, now, after: wanted }))
      ]}
    />
  )
}

/** What to ask and where: in the conversation, that only the person sends; without an AI, the site. */
function PriceButton({ of, withoutAi }: { of: Candidate; withoutAi: boolean }): React.JSX.Element {
  const { t } = useText()
  const words = useGameWords()
  const { own, goal, wishes } = of
  const what = (
    wishes.length > 0 ? wishes.flatMap(({ lines }) => words.lines(lines)) : linesOf(goal)
  ).join('; ')
  const ask = (): void =>
    askInConversation(
      t('improvePriceAsk', { piece: own.name ?? own.slotName, place: own.slotName, what })
    )
  return (
    <div className="im-acts">
      <Button kind="main" onClick={() => (withoutAi ? void openTrade() : ask())}>
        {t('improvePrice')}
      </Button>
      <small>{t(withoutAi ? 'improvePriceSite' : 'improvePriceNote')}</small>
    </div>
  )
}

/** Before any piece is known: what is read with Ctrl+C is turned on here, or a list is begun. */
function FirstPieces({ withoutAi }: { withoutAi: boolean }): React.JSX.Element | null {
  const { t } = useText()
  const isOff = useCopiedItem(({ state }) => state?.on === false)
  return isOff || !withoutAi ? (
    <div className="im-acts">
      {isOff ? (
        <Button kind="main" onClick={turnCopyOn}>
          {t('improveReadCopied')}
        </Button>
      ) : null}
      {withoutAi ? null : (
        <Button symbol="chat" onClick={() => askInConversation(t('shopStartAsk'))}>
          {t('shopStart')}
        </Button>
      )}
    </div>
  ) : null
}

/** The tab without a list: works with no AI at all. */
export function WeakestPiece(props: {
  withoutAi: boolean
  menu: React.ReactNode
}): React.JSX.Element {
  const { withoutAi, menu } = props
  const texts = useText()
  const { t } = texts
  const { all, isReading, hasOwn } = useCandidates()
  const [wanted, setWanted] = useState<ItemSlot | null>(null)
  const chosen = all.find(({ slot }) => slot === wanted)
  const big = chosen ?? (isReading ? undefined : all[0])
  const rest = all.filter((one) => one !== big)
  const rows = rest.map((one) => (
    <Row key={one.slot} of={one} onPress={() => setWanted(one.slot)} />
  ))
  if (!big) {
    const [title, text] = !hasOwn
      ? (['improveNoPieces', 'improveNoPiecesText'] as const)
      : isReading
        ? (['improveReading', 'improveReadingText'] as const)
        : (['improveNothing', 'improveNothingText'] as const)
    const [first, ember] = emberOf(t(title))
    return (
      <Showcase
        title={first}
        ember={ember ?? undefined}
        text={t(text)}
        menu={menu}
        rest={rows.length > 0 ? { title: t('improveOthers'), rows } : undefined}
      >
        {hasOwn ? null : <FirstPieces withoutAi={withoutAi} />}
        {hasOwn && !isReading ? (
          <div className="im-acts">
            <Button kind="main" onClick={() => openTab('tree')}>
              {t('improveTree')}
            </Button>
          </div>
        ) : null}
      </Showcase>
    )
  }
  const { slot, own, goal, wishes, gain } = big
  const isWeakest = big === all[0] && !isReading && gain !== null
  const [first] = lookLines(wishes, linesOf(own), texts)
  const piece = own.name ?? own.slotName
  const [title, ember] = swapTitle('improveSwap', thePiece(slot, own.kind, texts), texts)
  return (
    <Showcase
      above={t(isWeakest ? 'improveWeakest' : 'improveOther')}
      title={title}
      ember={ember}
      text={
        first
          ? t(wishes[0]?.better ? 'improveHasLittle' : 'improveHasNot', {
              piece,
              what: first.name
            })
          : t('improveAsked', { piece: goal.name ?? goal.slotName })
      }
      figure={{ drawing: figureOf(slot, own), kind: own.kind }}
      menu={menu}
      rest={
        rows.length > 0
          ? { title: t(isWeakest ? 'improveAfter' : 'improveOthers'), rows }
          : undefined
      }
    >
      {gain ? <Gain of={gain} /> : null}
      <Look of={big} />
      <PriceButton of={big} withoutAi={withoutAi} />
    </Showcase>
  )
}
