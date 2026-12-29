import { useState } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { ownPieceIn } from '../../../../shared/poe2/live'
import { useGearView } from '../build/gear-view'
import type { ShownItem } from '../build/shown-item'
import { openTrade } from '../browser/open-trade'
import { askInConversation } from '../chat/ask-in-conversation'
import { useGameWords } from '../game-tip/use-game-words'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useOwnPieces } from '../live/own-pieces-store'
import { isEmpty } from '../screens/Inventory'
import { PieceFigure } from '../shell/PieceFigure'
import { Button } from '../system/Button'
import { Change } from '../system/Numbers'
import { PieceFrame } from '../system/PieceFrame'
import { ListRow } from '../system/Rows'
import { emberOf } from '../system/Titled'
import { measureAgain } from '../wishes/wishes-in-turn'
import { isWithoutGain, type Said } from './improve-state'
import { lookLines, swapTitle, thePiece } from './improve-words'
import { NextStep, NO_PIECE } from './NoPiece'
import { joined, sayPlace } from './shopping-words'
import { Gain, Showcase, SideTable } from './Showcase'
import { useBlock } from './use-block'
import { useCandidates, type Candidate } from './use-candidates'

const MOST_NAMED = 3
const WITHOUT = {
  good: 'wishGood',
  costs: 'wishCosts',
  unique: 'wishUnique',
  'not-measured': 'wishNotMeasured',
  unknown: 'wishUnknown',
  'no-level': 'wishNoLevel',
  'not-in-hand': 'improveOnlyInHand',
  reading: 'improveMeasuring'
} as const satisfies Record<Exclude<Said, 'gain'>, TextKey>

/** What changed since the last measure, and only what the app saw change. */
const AGAIN = {
  level: 'improveReadingAgainText',
  'not-followed': 'improveReadingOffText',
  other: 'improveReadingText'
} as const satisfies Record<string, TextKey>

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

/** How many pieces were never copied, and how to: by their names while they are few. */
function sayMissing(missing: readonly string[], texts: Poe2Texts): string | null {
  const n = missing.length
  if (n === 0) {
    return null
  }
  const key =
    n === 1 ? 'improveMissingOne' : n <= MOST_NAMED ? 'improveMissingFew' : 'improveMissingMany'
  return texts.t(key, { n, places: joined(missing, texts) })
}

function Row({ of, onPress }: { of: Candidate; onPress: () => void }): React.JSX.Element {
  const { t } = useText()
  const { slot, own, gain, said } = of
  return (
    <ListRow
      picture={
        <PieceFrame name={own.name ?? own.slotName} picture={figureOf(slot, own)} size="small" />
      }
      title={own.slotName}
      text={
        gain?.why ??
        t(
          said === 'reading'
            ? 'improveMeasuring'
            : isWithoutGain(said)
              ? 'improveNoGainShort'
              : 'improveNoMeasureShort'
        )
      }
      aside={gain ? <Change turn="better">{gain.short}</Change> : null}
      waiting={said === 'reading'}
      onPress={onPress}
    />
  )
}

/** With a gain, what the engine measured; without one, only what the build has there. */
function Look({ of }: { of: Candidate }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { slot, own, goal, wishes, gain } = of
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  const gear = useGearView()
  const words = useGameWords()
  const base = ownPieceIn(worn, gear.weaponSet, slot)?.base
  const asked = gain ? wishes : [{ lines: linesOf(goal), instead: null, better: false }]
  return (
    <SideTable
      title={t(gain ? 'improveLook' : 'improveSideBySide')}
      heads={[t('improveLookNow'), t(gain ? 'improveLookFor' : 'improveLookAsked')]}
      lines={[
        // The gain was measured on the same base.
        ...(base && gain
          ? [{ name: t('improveBase'), now: words.name('bases', base), after: t('improveSame') }]
          : []),
        ...lookLines(asked, linesOf(own), texts).map(({ name, now, wanted }) => ({
          name,
          now,
          after: wanted
        }))
      ]}
    />
  )
}

/** What to ask and where: in the conversation, that only the person sends; without an AI, the site. */
function PriceButton({ of, withoutAi }: { of: Candidate; withoutAi: boolean }): React.JSX.Element {
  const { t } = useText()
  const { own, wishes } = of
  const what = wishes.flatMap(({ lines }) => lines).join('; ')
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

/** The stage at which the build changes pieces, for whoever gets ready before it. */
function NextBlock(): React.JSX.Element | null {
  const texts = useText()
  const block = useBlock(null)
  return block && block.places.length > 0 ? (
    <p className="im-old">
      {texts.t('improveNextBlock', {
        level: block.at,
        places: joined(
          block.places.map((place) => sayPlace(place, texts).toLowerCase()),
          texts
        )
      })}
    </p>
  ) : null
}

/** The words over a piece: only a measured gain asks for a change. */
function wordsOf(of: Candidate, texts: Poe2Texts): { title: [string, string]; text: string } {
  const { t } = texts
  const { slot, own, goal, wishes, said } = of
  const place = thePiece(slot, own.kind, texts)
  if (said === 'gain') {
    const [first] = lookLines(wishes, linesOf(own), texts)
    return {
      title: swapTitle('improveSwap', place, texts),
      text: first
        ? t(wishes[0]?.better ? 'improveHasLittle' : 'improveHasNot', {
            piece: own.name ?? own.slotName,
            what: first.name
          })
        : ''
    }
  }
  return {
    title: swapTitle(isWithoutGain(said) ? 'improveKeep' : 'improveNoMeasure', place, texts),
    text: `${t(WITHOUT[said])} ${t('improveAskedNow', { piece: goal.name ?? goal.slotName })}`
  }
}

/** The tab without a list: works with no AI at all. */
export function WeakestPiece(props: {
  withoutAi: boolean
  menu: React.ReactNode
}): React.JSX.Element {
  const { withoutAi, menu } = props
  const texts = useText()
  const { t } = texts
  const { all, standing, read, before, missing, otherSet } = useCandidates()
  const [wanted, setWanted] = useState<ItemSlot | null>(null)
  const isReading = read < all.length
  const chosen = all.find(({ slot }) => slot === wanted)
  const big = standing === 'whose' ? undefined : (chosen ?? all.find(({ gain }) => gain))
  const rows = (standing === 'whose' ? [] : all)
    .filter((one) => one !== big)
    .map((one) => <Row key={one.slot} of={one} onPress={() => setWanted(one.slot)} />)
  const unknown = sayMissing(missing, texts)
  const progress = { n: read, all: all.length }
  if (!big && standing !== 'gain') {
    const [name, says] =
      standing === 'reading' && before
        ? (['improveReadingAgain', AGAIN[before]] as const)
        : NO_PIECE[standing]
    const [title, ember] = emberOf(t(name))
    const isUnanswered = all.some((one) => one.said === 'unknown')
    const said =
      standing === 'missing'
        ? unknown
        : standing === 'failed' && !isUnanswered
          ? t(all.some((one) => one.said === 'no-level') ? 'wishNoLevel' : 'improveOnlyInHand')
          : says && t(says, { ...progress, ...(otherSet && { n: otherSet }) })
    return (
      <Showcase
        title={title}
        ember={ember ?? undefined}
        text={said ?? undefined}
        menu={menu}
        rest={rows.length > 0 ? { title: t('improveYours'), rows } : undefined}
      >
        {(standing === 'failed' || standing === 'reading') && unknown ? (
          <p className="im-old">{unknown}</p>
        ) : null}
        <div className="im-acts">
          <NextStep
            standing={standing}
            otherSet={otherSet}
            withoutAi={withoutAi}
            isUnanswered={isUnanswered}
          />
        </div>
        {standing === 'other-character' || standing === 'whose' ? null : <NextBlock />}
      </Showcase>
    )
  }
  if (!big) {
    return <Showcase title={t('shop')} menu={menu} />
  }
  const isFirst = big.gain !== null && big === all.find(({ gain }) => gain)
  const { title, text } = wordsOf(big, texts)
  const note = [isReading ? t('improveStillMeasuring', progress) : null, unknown]
    .filter(Boolean)
    .join(' ')
  return (
    <Showcase
      above={t(
        !isFirst
          ? 'improveOther'
          : isReading
            ? 'improveSoFar'
            : unknown
              ? 'improveWeakestKnown'
              : 'improveWeakest'
      )}
      title={title[0]}
      ember={title[1]}
      text={text}
      figure={{ drawing: figureOf(big.slot, big.own), kind: big.own.kind }}
      menu={menu}
      note={note}
      picked={wanted}
      rest={
        rows.length > 0
          ? { title: t(isFirst && !isReading ? 'improveAfter' : 'improveOthers'), rows }
          : undefined
      }
    >
      {big.gain ? <Gain of={big.gain} /> : null}
      <Look of={big} />
      {big.gain ? <PriceButton of={big} withoutAi={withoutAi} /> : null}
      {big.said === 'unknown' ? (
        <div className="im-acts">
          <Button kind="main" onClick={measureAgain}>
            {t('improveAgain')}
          </Button>
        </div>
      ) : null}
      <NextBlock />
    </Showcase>
  )
}
