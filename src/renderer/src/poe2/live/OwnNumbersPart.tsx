import { useMemo } from 'react'
import { STATS } from '../../../../shared/poe2/highlight-targets'
import type { JewelLeftOut, OwnSlot } from '../../../../shared/poe2/live'
import { shownDamageOf, shownNumbers } from '../build/calculated'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { RuledTitle } from '../screens/Panel'
import { isPercentStat } from '../screens/screen-parts'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { ownNumbersNote } from './live-words'
import { useOwnMeasuring } from './own-numbers-store'
import { undoWear, useOwnPieces } from './own-pieces-store'
import { usePieceCheck } from './PieceCheck'
import { SLOT_WORDS } from './slot-words'
import { PiecesOwner } from './WhosePieces'

const DAMAGE = {
  player: 'damagePerSecond',
  minions: 'liveMinions',
  oneMinion: 'liveOneMinion'
} as const

const placesIn = (t: Poe2Texts['t'], slots: readonly OwnSlot[]): string =>
  slots.map((slot) => t(SLOT_WORDS[slot])).join(', ')

const JEWEL_LEFT = {
  whole: 'liveJewelWhole',
  around: 'liveJewelAround',
  lines: 'liveJewelLines'
} as const

const sayJewelLeft = ({ what, lines }: JewelLeftOut, t: Poe2Texts['t']): string =>
  [
    what !== 'lines' ? t(JEWEL_LEFT[what]) : '',
    lines.length > 0 ? t(JEWEL_LEFT.lines, { lines: lines.join('; ') }) : ''
  ]
    .filter(Boolean)
    .join(' ')

/** The build was saved after the person kept these: said, with the way back. */
function TookOver(): React.JSX.Element | null {
  const { t } = useText()
  const slots = useOwnPieces((state) => state.tookOver)
  return slots.length === 0 ? null : (
    <>
      <p role="status">{t('liveTookOver', { places: placesIn(t, slots) })}</p>
      <button type="button" className="secondary" onClick={() => void undoWear()}>
        {t('liveMineBack')}
      </button>
    </>
  )
}

/** Life, damage and the rest with the level and the tree the person really has, and whose the pieces
 *  in that sum are. */
export function OwnNumbersPart(): React.JSX.Element | null {
  const { t, n } = useText()
  const check = usePieceCheck()
  const { numbers, isMeasuring } = useOwnMeasuring()
  const isUnsure = useOwnPieces(({ pieces }) => pieces.whose === 'unsure' && pieces.everyone > 0)
  const known = numbers?.status === 'calculated' ? numbers : null
  // What the numbers count is only for who asks.
  const tip = useTipPiece(
    useMemo(
      () =>
        known && {
          kind: 'words',
          title: t('liveNow'),
          lines: [
            ownNumbersNote({ t }, known),
            t(known.progress === 'end' ? 'liveCountsAll' : 'liveCountsSome')
          ]
        },
      [known, t]
    )
  )
  if (!isMeasuring && !numbers) {
    return null
  }
  const lacksPieces = numbers?.status === 'not-calculated' && numbers.reason === 'no-pieces'
  const stats = known ? shownNumbers(known.stats) : {}
  return (
    <>
      <RuledTitle>{t('liveNow')}</RuledTitle>
      {isMeasuring ? (
        <p className="muted" role="status">
          <Ember moving size={18} /> {t('calculating')}
        </p>
      ) : null}
      {known ? (
        <>
          <dl className="own-numbers" {...tip}>
            {STATS.filter((stat) => stats[stat] !== undefined).map((stat) => (
              <div key={stat}>
                <dt>
                  <Icon name={stat} size={16} />
                  {t(
                    stat === 'damage'
                      ? DAMAGE[shownDamageOf(known.stats)]
                      : stat === 'shield'
                        ? 'shieldShort'
                        : stat
                  )}
                </dt>
                <dd>{isPercentStat(stat) ? `${stats[stat]}%` : n(stats[stat] ?? 0)}</dd>
              </div>
            ))}
          </dl>
          {known.progress === 'unknown' ? <p className="muted">{t('liveSeeInGame')}</p> : null}
          {isUnsure ? <p>{t('piecesUnsure')}</p> : <PiecesOwner words="piecesOf" />}
          {known.unread.length > 0 ? (
            <p>{t('liveUnread', { places: placesIn(t, known.unread) })}</p>
          ) : null}
          {known.jewels?.map((left) => (
            <p key={left.slot}>{sayJewelLeft(left, t)}</p>
          ))}
          {known.withoutAscendancy ? <p className="muted">{t('liveNoAscendancy')}</p> : null}
        </>
      ) : !isMeasuring ? (
        <p>{t(lacksPieces ? 'liveNeedsPieces' : 'liveNotMeasured')}</p>
      ) : null}
      <TookOver />
      <button
        type="button"
        className={lacksPieces ? 'secondary' : 'quiet own-check'}
        onClick={check}
      >
        {t(lacksPieces ? 'unsaidPiecesBring' : 'checkTitle')}
      </button>
    </>
  )
}
