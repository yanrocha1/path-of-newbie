import {
  isShownChange,
  SWAP_ATTRIBUTES,
  type SwapAttribute,
  type SwapCard as Card,
  type SwapPiece
} from '../../../../shared/poe2/swap'
import { isUncounted, rewardsMayCover } from '../../../../shared/poe2/build/campaign-rewards'
import type { StatId } from '../../../../shared/poe2/highlight-targets'
import { useGameWords } from '../game-tip/use-game-words'
import { useExplosionName } from '../build/damage-skill'
import { useOwnLevel } from '../build/shown-character'
import { useText, type TextKey } from '../i18n/use-text'
import { isPercentStat } from '../screens/screen-parts'
import { Icon } from '../shell/Icon'
import { damageLabel } from './swap-words'
import { pieceName } from './piece-in-game'
import { ATTRIBUTE_TEXT, counted, nameOf, SwapSides } from './SwapSides'
import { SwapWorseList, type WorseNames } from './SwapWorse'

const RESISTANCES = ['fire', 'cold', 'lightning', 'chaos'] as const satisfies readonly StatId[]

function Change(props: {
  before: number | null
  after: number | null
  percent?: boolean
}): React.JSX.Element {
  const { t, n } = useText()
  const { before, after } = props
  const show = (value: number | null): string =>
    value === null ? t('notInformed') : `${n(value)}${props.percent ? '%' : ''}`
  const change = before === null || after === null ? 0 : after - before
  return (
    <b
      className="swap-change"
      data-change={change === 0 ? undefined : change > 0 ? 'gain' : 'loss'}
    >
      {before === after ? (
        show(before)
      ) : (
        <>
          <span className="was">
            <span className="sr-only">{t('before')} </span>
            {show(before)}
          </span>
          <Icon name="arrow" />
          <span>
            <span className="sr-only">{t('after')} </span>
            {show(after)}
          </span>
          {change === 0 ? null : (
            <small>
              {change > 0 ? '+' : '−'}
              {n(Math.abs(change))}
            </small>
          )}
        </>
      )}
    </b>
  )
}

/** The engine tells only how much the cost changes, not what it is. */
function ManaCost({ skill, by }: { skill: string; by: number | null }): React.JSX.Element {
  const { t, n } = useText()
  const percent = by === null ? null : Math.round(by * 100)
  return (
    <div className="swap-row">
      <span>
        <Icon name="mana" />
        {t('swapMana', { skill })}
      </span>
      <b
        className="swap-change"
        data-change={percent ? (percent < 0 ? 'gain' : 'loss') : undefined}
      >
        {percent === null ? (
          t('notInformed')
        ) : percent === 0 ? (
          t('swapSame')
        ) : (
          <small>
            {percent > 0 ? '+' : '−'}
            {n(Math.abs(percent))}%
          </small>
        )}
      </b>
    </div>
  )
}

type Names = Partial<Record<StatId, TextKey>>
type NumberRow = {
  readonly key: string
  readonly row: React.JSX.Element
  /** False also when the engine did not tell: the row says so. */
  readonly changes: boolean
}

const OF_DAMAGE = {
  part: 'damageStored',
  unknown: 'damageCannotOf'
} as const

/** Damage, effective life and whatever changes are in sight; what stays the same is a click away. */
function Numbers(props: { card: Card; names?: Names; worseNames?: WorseNames }): React.JSX.Element {
  const { card, names, worseNames } = props
  const { t } = useText()
  const words = useGameWords()
  const { before, after, damage, explosion, effectiveLife, chaosImmune } = card
  const explosionName = useExplosionName()
  const row = (stat: StatId, label: TextKey = stat): React.JSX.Element => (
    <div key={stat} className="swap-row">
      <span>
        <Icon name={stat} />
        {t(label)}
      </span>
      <Change before={before[stat]} after={after[stat]} percent={isPercentStat(stat)} />
    </div>
  )
  const resistances = RESISTANCES.filter((stat) => stat !== 'chaos' || !chaosImmune)
  const costs = card.manaCosts ?? [{ skill: card.skill?.name ?? damage.skill, by: card.manaCost }]
  const rows: readonly NumberRow[] = [
    ...(['life', 'shield', ...resistances] as const).map((stat) => ({
      key: stat,
      row: row(stat, names?.[stat]),
      changes: before[stat] !== after[stat]
    })),
    ...costs.map(({ skill, by }, at) => ({
      key: `mana-${at}`,
      row: <ManaCost key={`mana-${at}`} skill={words.name('gems', skill)} by={by} />,
      changes: by !== null && Math.round(by * 100) !== 0
    }))
  ]
  const rest = rows.filter(({ changes }) => !changes)
  // One kept by an earlier version may still list what no number shows.
  const worse = card.worse && card.worse.filter(isShownChange)
  // A slower skill is said above: "nothing gets worse" would deny it.
  const hasNoLoss = worse?.length === 0 && !card.feel?.length
  const about =
    damage.of === 'total' ? 'swapOfTotal' : damage.of === 'all-minions' ? 'swapOfAllMinions' : null
  return (
    <div className="swap-numbers" role="group" aria-label={t('swapWhat')}>
      <p>{t('swapOfBuild')}</p>
      {row('damage', damageLabel(card))}
      {/* Only part of the damage: hidden, it would be taken for all of it. */}
      {about === null || damage.is ? (
        <p>
          {t(damage.is ? OF_DAMAGE[damage.is] : 'swapOfSkill', {
            skill: words.name('gems', damage.skill)
          })}
        </p>
      ) : null}
      {damage.countsSwap || !card.skill ? null : (
        <p className="swap-warning">
          {t('swapNotCounted', { changed: words.name('gems', card.skill.name) })}
        </p>
      )}
      {explosion ? (
        <div className="swap-row">
          <span>
            <Icon name="damage" />
            {explosionName}
          </span>
          <Change {...explosion} />
        </div>
      ) : null}
      {effectiveLife ? (
        <div className="swap-row">
          <span>
            <Icon name="life" />
            {t('effectiveLife')}
          </span>
          <Change {...effectiveLife} />
        </div>
      ) : null}
      {rows.filter(({ changes }) => changes).map((one) => one.row)}
      {worse?.length === 0 ? null : <SwapWorseList worse={worse} names={worseNames} />}
      <details className="swap-rest">
        {/* A support may take away an effect nobody measures: never "the rest stays the same". */}
        <summary>{t(rest.length === 0 ? 'swapAbout' : 'swapRest')}</summary>
        {rest.map((one) => one.row)}
        {about ? <p>{t(about)}</p> : null}
        {effectiveLife ? <p>{t('swapEffectiveLife')}</p> : null}
        {hasNoLoss ? <SwapWorseList worse={worse} names={worseNames} /> : null}
      </details>
    </div>
  )
}

function Warnings(props: {
  card: Card
  choosing: boolean
  onAttribute?: (attribute: SwapAttribute) => void
}): React.JSX.Element {
  const { t, n } = useText()
  const words = useGameWords()
  const { lacks, points, kind, out, level } = props.card
  // The card has the level of the build.
  const mine = useOwnLevel()
  const [first] = props.card.in
  const inGame = (piece: SwapPiece): string =>
    pieceName(piece, piece.kind ?? (kind === 'step' ? 'point' : kind), words)
  const name = first ? inGame(first) : ''
  const unread = props.card.unread.map((english) => {
    const piece = [...out, ...props.card.in].find((one) => one.name === english)
    return piece ? inGame(piece) : english
  })
  const uncounted = props.card.rewardsUncounted ?? false
  let warn = false
  const short: string[] = []
  const maybe: string[] = []
  for (const name of [...SWAP_ATTRIBUTES, 'spirit' as const]) {
    const missing = lacks[name]
    if (missing) {
      const list = rewardsMayCover(uncounted, name, missing) ? maybe : short
      warn ||= list === short && isUncounted(uncounted, name)
      list.push(t('swapLack', { n: n(missing), what: t(ATTRIBUTE_TEXT[name]) }))
    }
  }
  const unknown = [...SWAP_ATTRIBUTES, 'spirit' as const].filter((name) => lacks[name] === null)
  const { onlyInSet } = props.card
  const ascendancy = points?.ascendancy
  // Those of one weapon set use the points of that set.
  const needed = points ? points.spent - points.back - (onlyInSet?.points.length ?? 0) : 0
  return (
    <>
      {ascendancy ? (
        <p className={ascendancy.spent > ascendancy.back ? 'swap-warning' : undefined}>
          {t('swapAscendancyPoints', {
            spent: ascendancy.spent,
            back: ascendancy.back,
            total: ascendancy.total,
            most: ascendancy.most
          })}{' '}
          {ascendancy.spent > ascendancy.back
            ? t('swapAscendancyNeeded', { n: ascendancy.spent - ascendancy.back })
            : null}
        </p>
      ) : null}
      {ascendancy?.choose.length ? (
        <p className="swap-warning">
          {t('swapChooseInside', {
            list: ascendancy.choose.map((name) => pieceName({ name }, 'point', words)).join(', ')
          })}
        </p>
      ) : null}
      {points && (!ascendancy || points.spent + points.back > 0) ? (
        <p>
          {t('swapPoints', { spent: points.spent, back: points.back })}{' '}
          {needed > 0
            ? t(needed === 1 ? 'swapOnePointNeeded' : 'swapPointsNeeded', { n: needed })
            : null}
        </p>
      ) : null}
      {onlyInSet ? (
        <p className="swap-warning">
          {t('swapOnlyInSet', {
            set: onlyInSet.set,
            list: counted(onlyInSet.points)
              .map((one) => nameOf(one, 'point', words, t))
              .join(', ')
          })}
        </p>
      ) : null}
      {level && level.asks === null ? (
        <p className="swap-warning">{t('swapLevelUnknown', { name })}</p>
      ) : null}
      {level?.asks && level.asks > (mine ?? level.has) ? (
        <p className="swap-warning">
          {t(mine === null ? 'swapLevelBuild' : 'swapLevelHigher', {
            name,
            asks: level.asks,
            has: mine ?? level.has
          })}
        </p>
      ) : null}
      {short.length > 0 ? (
        <p className="swap-warning">
          {t('swapLacks', { list: short.join(', ') })}
          {warn && maybe.length === 0 ? ` ${t('checkUncounted')}` : null}
        </p>
      ) : null}
      {maybe.length > 0 ? (
        <p className="swap-warning">{t('swapLacksMaybe', { list: maybe.join(', ') })}</p>
      ) : null}
      {unknown.length > 0 ? (
        <p className="swap-warning">
          {t('swapLacksUnknown', {
            list: unknown.map((name) => t(ATTRIBUTE_TEXT[name])).join(', ')
          })}
        </p>
      ) : null}
      {unread.length > 0 ? (
        <p className="swap-warning">{t('swapUnread', { list: unread.join(', ') })}</p>
      ) : null}
      {kind === 'support' && out.length === 0 ? <p>{t('swapOneMoreSocket')}</p> : null}
      {points && points.attributes > 0 && props.onAttribute ? (
        <fieldset className="swap-attributes" disabled={props.choosing}>
          <legend>
            {t(points.attributes === 1 ? 'swapOneAttribute' : 'swapAttributes', {
              n: points.attributes
            })}
          </legend>
          {SWAP_ATTRIBUTES.map((attribute) => (
            <button
              key={attribute}
              type="button"
              aria-pressed={points.attribute === attribute}
              onClick={() => props.onAttribute?.(attribute)}
            >
              {t(ATTRIBUTE_TEXT[attribute])}
            </button>
          ))}
          {points.attribute === null ? <small>{t('swapAttributeGuess')}</small> : null}
        </fieldset>
      ) : null}
      {points?.attribute && !props.onAttribute ? (
        <p>{t('swapAttributeChosen', { name: t(ATTRIBUTE_TEXT[points.attribute]) })}</p>
      ) : null}
    </>
  )
}

/** What leaves, what enters and what the engine says of it. It only shows; the buttons come after. */
export function SwapCard(props: {
  card: Card
  choosing: boolean
  onAttribute?: (attribute: SwapAttribute) => void
  /** What the screen around it calls a number, when not as here. */
  names?: Names
  worseNames?: WorseNames
}): React.JSX.Element {
  const { card } = props
  return (
    <>
      <SwapSides card={card} />
      <Numbers card={card} names={props.names} worseNames={props.worseNames} />
      <Warnings {...props} />
    </>
  )
}
