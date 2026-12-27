import {
  uncutName,
  uncutOf,
  type GemOrder,
  type OrderedGem,
  type OrderedSupport
} from '../../../../shared/poe2/gem-order'
import { useBuildNumbers } from '../build/build-numbers'
import { chooseSets, useBuild } from '../build/current-build'
import { SetPicker } from '../build/SetPicker'
import { useShownGems, type NamedGem, type ShownGemTips } from '../build/shown-pieces'
import { useCheckedClass } from '../check-up/check-light'
import { AuthorMark } from '../game-tip/AuthorMark'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useAskedGains } from '../gem-order/gem-gains'
import { toggleGemMark } from '../gem-order/gem-marks-store'
import { useGemOrder } from '../gem-order/gem-order-now'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { GEM_WHY } from '../i18n/pt-gem-order'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { GemStone } from '../shell/GemStone'
import { RuledTitle } from './Panel'
import '../styles/poe2-gems.css'

const isNoted = ({ tip }: Pick<NamedGem, 'tip'>): boolean =>
  tip.kind === 'gem' && (tip.author?.length ?? 0) > 0

/** Its number is the box to mark: the stone keeps its hint, which a click holds open. */
function Support(props: {
  support: NamedGem
  ordered: OrderedSupport
  place: number
  onMark: () => void
}): React.JSX.Element {
  const { support, ordered, place } = props
  const { t } = useText()
  return (
    <li className={ordered.isPlaced ? 'placed' : undefined}>
      <button
        type="button"
        className="gem-mark"
        aria-pressed={ordered.isPlaced}
        aria-label={t('gemMark', { name: support.name, n: place })}
        title={t('gemPlaced')}
        onClick={props.onMark}
      >
        {ordered.isPlaced ? <Icon name="accept" inherit /> : place}
      </button>
      <div {...useTipPiece(support.tip)}>
        <GemStone name={support.english} image={support.image} support />
        <span>
          {/* The number never goes to a line of its own. */}
          {support.name.replace(/ (?=[IV]+$)/, '\u00a0')}
          {ordered.later === null || ordered.isPlaced ? null : (
            <small>{t('gemLater', { n: ordered.later })}</small>
          )}
        </span>
        {isNoted(support) ? <AuthorMark label={t('authorTip')} /> : null}
      </div>
    </li>
  )
}

/** One skill and, inside the same frame, the supports that change it. */
function GemCard(props: {
  gem: ShownGemTips
  ordered: OrderedGem
  place: number
  /** The name of the skill said before this one that has the same supports. */
  sharesWith: string | undefined
  onMark: (key: string) => void
}): React.JSX.Element {
  const { gem, ordered, place, sharesWith } = props
  const { t, n } = useText()
  const pointedAt = useHighlightNumber(`gem:${gem.id}`)
  const number = gem.pointable ? pointedAt : null
  const checked = useCheckedClass(`gem:${gem.english}`)
  const damage = useBuildNumbers().skills.get(gem.english)
  const why = ordered.why === null || ordered.why === 'off' ? null : t(GEM_WHY[ordered.why])
  const facts = [
    ...(ordered.later === null ? [] : [t('gemLater', { n: ordered.later })]),
    ...(gem.level === null ? [] : [t('level', { n: gem.level })]),
    ...(gem.quality > 0 ? [t('quality', { n: gem.quality })] : [])
  ]
  return (
    <article
      className={['gem', gem.enabled ? '' : 'off', number === null ? checked : 'lit']
        .filter(Boolean)
        .join(' ')}
    >
      <header {...useTipPiece(gem.tip)}>
        <span className="gem-place">
          <span className="sr-only">{t('gemPlace', { n: place })}</span>
          <span aria-hidden>{place}</span>
        </span>
        <GemStone name={gem.english} image={gem.image} />
        <div>
          <b>{gem.name}</b>
          {why ? <small className="gem-why">{why}</small> : null}
          {facts.length > 0 ? <small>{facts.join(' · ')}</small> : null}
        </div>
        {isNoted(gem) ? <AuthorMark label={t('authorTip')} /> : null}
        {gem.enabled ? null : <em>{t('gemOff')}</em>}
        {damage === undefined ? null : (
          <span className="gem-damage">
            <b>{n(damage)}</b>
            <small>{t('damagePerSecond')}</small>
          </span>
        )}
      </header>
      {gem.supports.length === 0 ? (
        <p className="muted">{t('noSupports')}</p>
      ) : sharesWith ? (
        <p className="muted">{t('gemSameSupports', { name: sharesWith })}</p>
      ) : (
        <ul>
          {ordered.supports.map((one, index) => {
            const support = gem.supports[one.at]
            return support ? (
              <Support
                key={one.key}
                support={support}
                ordered={one}
                place={index + 1}
                onMark={() => props.onMark(one.key)}
              />
            ) : null
          })}
        </ul>
      )}
      <HighlightMark number={number} />
    </article>
  )
}

function GemSets(): React.JSX.Element | null {
  const { t } = useText()
  const { build, selection } = useBuild()
  return build && selection ? (
    <SetPicker
      label={t('gemSet')}
      value={selection.skillSetId}
      sets={build.sets.skills}
      onChange={(skillSetId) => chooseSets({ skillSetId })}
    />
  ) : null
}

/** The two things to do now, answered before anything else is read. */
function NextGems(props: {
  order: GemOrder
  nameOf: (english: string) => string
  onMark: (key: string) => void
}): React.JSX.Element {
  const { order, nameOf } = props
  const { raiseFirst, nextSupport, skills } = order
  const { t } = useText()
  const { language } = useGameWords()
  const uncutSaid = (name: string, key: 'gemUncut' | 'gemUncutUp'): readonly string[] => {
    const uncut = uncutOf(name)
    return uncut ? [t(key, { gem: uncutName(uncut, language), n: uncut.level })] : []
  }
  const why = raiseFirst?.why && raiseFirst.why !== 'off' ? [t(GEM_WHY[raiseFirst.why])] : []
  const supports = skills.filter(({ why: of }) => of !== 'off').flatMap((skill) => skill.supports)
  return (
    <div className="gems-next">
      <div>
        <div>
          <small>{t('gemRaiseFirst')}</small>
          <b>{raiseFirst ? nameOf(raiseFirst.name) : t('gemNoRaise')}</b>
          {raiseFirst ? (
            <Said parts={[...why, ...uncutSaid(raiseFirst.name, 'gemUncutUp')]} />
          ) : null}
        </div>
      </div>
      {supports.length === 0 ? null : (
        <div>
          <div aria-live="polite">
            <small>{t('gemNextSupport')}</small>
            <b>
              {nextSupport
                ? nameOf(nextSupport.support.name)
                : t(
                    supports.every(({ isPlaced }) => isPlaced) ? 'gemAllPlaced' : 'gemNoSupportYet'
                  )}
            </b>
            {nextSupport ? (
              <Said
                parts={[
                  t('gemSupportIn', { skill: nameOf(nextSupport.skill.name) }),
                  ...uncutSaid(nextSupport.support.name, 'gemUncut')
                ]}
              />
            ) : null}
          </div>
          {nextSupport ? (
            <button
              type="button"
              className="action"
              onClick={() => props.onMark(nextSupport.support.key)}
            >
              <Icon name="accept" />
              {t('gemPlaced')}
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}

const Said = ({ parts }: { parts: readonly string[] }): React.JSX.Element => (
  <span className="muted">
    {parts.map((part) => (
      <span key={part}>{part}</span>
    ))}
  </span>
)

export function GemCards(): React.JSX.Element {
  const { t } = useText()
  const words = useGameWords()
  const gems = useShownGems()
  useAskedGains()
  const shown = useGemOrder()
  const byId = new Map(gems.map((gem) => [gem.id, gem]))
  const mark = (key: string): void => {
    if (shown) {
      toggleGemMark(shown.owner, key)
    }
  }
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  return (
    <section className="gems">
      <RuledTitle end={isBuild ? <GemSets /> : undefined}>
        {t('gemsAndSupports')}
        {gems.length > 1 ? <small className="gems-note">{t('gemOrderNote')}</small> : null}
      </RuledTitle>
      {gems.length === 0 ? <p className="muted">{t('noGems')}</p> : null}
      {shown && gems.length > 0 ? (
        <NextGems
          order={shown.order}
          nameOf={(english) => words.name('gems', english)}
          onMark={mark}
        />
      ) : null}
      <div className="gem-cards">
        {shown?.order.skills.map((ordered, index) => {
          const gem = byId.get(ordered.id)
          return gem ? (
            <GemCard
              key={gem.id}
              gem={gem}
              ordered={ordered}
              place={index + 1}
              sharesWith={byId.get(ordered.sharesWith ?? '')?.name}
              onMark={mark}
            />
          ) : null
        })}
      </div>
    </section>
  )
}
