import { useMemo } from 'react'
import { STATS, type StatId } from '../../../../shared/poe2/highlight-targets'
import type { JewelLeftOut, OwnSlot } from '../../../../shared/poe2/live'
import { numberFacts, shownDamageOf, shownDamageSkill, shownNumbers } from '../build/calculated'
import { useDamageSkill } from '../build/damage-skill'
import { sayDamageFact, sayDamageOwner } from '../build/number-facts-words'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { RuledTitle } from '../screens/Panel'
import { isPercentStat } from '../screens/screen-parts'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { ownNumbersNote, unknownNote } from './live-words'
import { OwnBonuses } from './MatchGame'
import { useOwnMeasuring } from './own-numbers-store'
import { useOwnPieces } from './own-pieces-store'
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

/** Life, damage and the rest with the level and the tree the person really has, and whose the pieces
 *  in that sum are. */
export function OwnNumbersPart(): React.JSX.Element | null {
  const { t, n } = useText()
  const words = useGameWords()
  const check = usePieceCheck()
  const { numbers, isMeasuring, last = null } = useOwnMeasuring()
  const isUnsure = useOwnPieces(({ pieces }) => pieces.whose === 'unsure' && pieces.everyone > 0)
  const isKnown = numbers?.status === 'calculated'
  const known = isKnown ? numbers : last
  // What the numbers count is only for who asks.
  const tip = useTipPiece(
    useMemo(
      () =>
        known && {
          kind: 'words',
          title: t('liveNow'),
          lines: [
            ...(isKnown ? [ownNumbersNote({ t }, known)] : []),
            t(
              known.bonusesAssumed
                ? 'liveCountsUsual'
                : known.rewardsUnknown
                  ? 'liveCountsSome'
                  : 'liveCountsAll'
            ),
            sayDamageFact(numberFacts(known.stats), { t, n }, words) ?? ''
          ].filter(Boolean)
        },
      [isKnown, known, t, n, words]
    )
  )
  const skill = useDamageSkill(known ? shownDamageSkill(known.stats) : undefined)
  if (!isMeasuring && !numbers) {
    return null
  }
  const unsaid = known && unknownNote({ t }, known)
  const lacksPieces = numbers?.status === 'not-calculated' && numbers.reason === 'no-pieces'
  const stats = known ? shownNumbers(known.stats) : {}
  const facts = known && numberFacts(known.stats)
  const said = (value: number | undefined, stat: StatId): string =>
    stat === 'chaos' && facts?.chaosImmune
      ? t('chaosImmune')
      : stat === 'damage' && value === undefined && facts?.unknownDamage
        ? t('damageCannot')
        : value === undefined
          ? t('notInformed')
          : isPercentStat(stat)
            ? `${value}%`
            : n(value)
  return (
    <>
      <RuledTitle>{t('liveNow')}</RuledTitle>
      {isMeasuring ? (
        <p className="muted" role="status">
          <Ember moving size={18} /> {t(known ? 'numbersLast' : 'calculating')}
        </p>
      ) : last ? (
        <p className="muted">{t('numbersNotUpdated')}</p>
      ) : null}
      {known ? (
        <>
          <dl className="own-numbers" {...tip}>
            {STATS.filter(
              (stat) =>
                stats[stat] !== undefined ||
                stat === 'damage' ||
                (stat === 'chaos' && facts?.chaosImmune)
            ).map((stat) => (
              <div key={stat}>
                <dt>
                  <Icon name={stat} size={16} />
                  <span>
                    {t(
                      stat === 'damage'
                        ? DAMAGE[shownDamageOf(known.stats)]
                        : stat === 'shield'
                          ? 'shieldShort'
                          : stat
                    )}
                    {stat === 'damage' && skill ? (
                      <small>{facts ? sayDamageOwner(skill, facts, { t }) : skill}</small>
                    ) : null}
                    {stat === 'damage' && !skill && facts?.unknownDamage ? (
                      <small>{words.name('gems', facts.unknownDamage.skill)}</small>
                    ) : null}
                  </span>
                </dt>
                <dd>{said(stats[stat], stat)}</dd>
              </div>
            ))}
          </dl>
          {unsaid ? <p className="muted">{unsaid}</p> : null}
          <OwnBonuses />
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
