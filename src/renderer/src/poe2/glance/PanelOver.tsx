import type { LastValue } from '../../../../shared/poe2/copied-item'
import type { PanelNext, PanelView } from '../../../../shared/poe2/windows/panel'
import { Drawing } from '../copied-item/CopiedItem'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { useEachMinute } from '../last-values/use-each-minute'
import { sayAge } from '../last-values/value-age'
import { NextSet } from '../playing/NextSet'
import { sayPrice, sayWorth, valueToShow, whenOf } from '../prices/price-words'
import { sayAmount } from '../prices/range-words'
import { ValueLines } from '../prices/ValueLines'
import { Engraving } from '../system/Engraving'
import { useAppAlive } from './use-app-alive'

const nameOf = ({ head }: Pick<LastValue['card'], 'head'>, { t }: Poe2Texts): string =>
  (head.said ?? head).name ?? t('copiedUnnamed')

const UNSOUGHT = { off: 'panelValueOff', untold: 'panelValueUntold' } as const

/** Never "no value": who is new would take it for an item that is worth nothing. */
const whyNoValue = ({ last, unsought }: PanelView): TextKey =>
  unsought
    ? UNSOUGHT[unsought]
    : last?.card.whole
      ? 'panelOnlyWhole'
      : last?.card.asksWorth
        ? 'worthLooking'
        : 'panelNoValue'

function LastItem({ view, texts }: { view: PanelView; texts: Poe2Texts }): React.JSX.Element {
  const { t } = texts
  const { last } = view
  if (!last) {
    return <p className="panel-say">{t(view.copies ? 'panelCopy' : 'panelCopyOff')}</p>
  }
  const { card, at } = last
  const { base } = card.head.said ?? card.head
  const hasValue = Boolean(card.price || card.worth)
  const under = view.isAdjusted && !card.whole ? t('panelNotAdjusted') : base
  return (
    <>
      <header>
        <Drawing head={card.head} about={card.about} />
        <span className="copied-name" data-rarity={card.head.rarity}>
          <b>{nameOf(card, texts)}</b>
          {under ? <small>{under}</small> : null}
        </span>
        {at === null || !hasValue ? null : (
          <small className="panel-quiet">{sayAge(at, texts)}</small>
        )}
      </header>
      <div className="copied-price panel-value">
        {hasValue ? (
          <ValueLines card={card} texts={texts} large />
        ) : (
          <span>{t(whyNoValue(view))}</span>
        )}
      </div>
    </>
  )
}

function Rates({ view, texts }: { view: PanelView; texts: Poe2Texts }): React.JSX.Element {
  const { t } = texts
  const { rates } = view
  if (!rates) {
    return <p className="panel-say">{t('panelNoRates')}</p>
  }
  const { divine, chaos, at } = rates
  return (
    <>
      <div className="panel-coins">
        {[
          { name: 'Divine', worth: divine },
          { name: 'Chaos', worth: chaos }
        ].map(({ name, worth }) => (
          <p key={name}>
            1 {name}
            <b>
              ≈ {sayAmount(worth, texts)} <small>Exalted</small>
            </b>
          </p>
        ))}
      </div>
      <p className="panel-quiet">
        {t('panelRates', {
          when: whenOf(at, texts),
          chaos: sayAmount(divine / chaos, texts)
        })}
      </p>
    </>
  )
}

/** The same number and the same trust the card gave it. */
function BeforeRow({ of, texts }: { of: LastValue; texts: Poe2Texts }): React.JSX.Element | null {
  const { t } = texts
  const { card, at } = of
  const { worth, price } = valueToShow(card)
  const said =
    worth && !price
      ? sayWorth(worth, texts)
      : price?.is === 'price'
        ? sayPrice({ ...price, pile: 1 }, texts)
        : null
  if (!said) {
    return null
  }
  const isWeak = 'isWeak' in said ? said.isWeak : said.warning !== null
  const trust =
    'trust' in said
      ? said.trust
      : t(
          said.warning
            ? 'trustLow'
            : card.head.rarity === 'unique'
              ? 'priceOfName'
              : 'priceEstimated'
        ).toLowerCase()
  return (
    <li>
      <Drawing head={card.head} about={card.about} />
      <span>
        <b>{nameOf(card, texts)}</b>
        <small>{sayAge(at, texts)}</small>
      </span>
      <span>
        <b>{said.value}</b>
        {trust ? <small data-weak={isWeak || undefined}>{trust}</small> : null}
      </span>
    </li>
  )
}

const TO_DO: Record<Exclude<PanelNext['is'], 'point'>, TextKey> = {
  waiting: 'winWaiting',
  'no-build': 'panelNoBuild',
  who: 'panelSayInApp',
  'how-many': 'panelSayInApp',
  'all-taken': 'playAllTaken'
}

function NextPoint({ next, texts }: { next: PanelNext; texts: Poe2Texts }): React.JSX.Element {
  const { t } = texts
  if (next.is !== 'point') {
    return (
      <>
        {next.is === 'who' || next.is === 'how-many' ? (
          <h2>{t(next.is === 'who' ? 'playWho' : 'playHowMany')}</h2>
        ) : null}
        <p className="panel-say">{t(TO_DO[next.is])}</p>
      </>
    )
  }
  return (
    <>
      <p className="panel-quiet">{t('panelNext')}</p>
      <h1>{next.name}</h1>
      <NextSet next={next.sets} texts={texts} />
      {next.line ? (
        <p className="panel-line" data-doubt={next.isDoubt || undefined}>
          {next.line}
        </p>
      ) : null}
    </>
  )
}

/** Opened by the person over the game: it only shows, and nothing in it can be pressed. */
export function PanelOver({
  view,
  texts
}: {
  view: PanelView
  texts: Poe2Texts
}): React.JSX.Element | null {
  const { t } = texts
  const { corner, inset, height, scale, before } = view
  const isAlive = useAppAlive()
  useEachMinute()
  const [side, end] = corner.split('-')
  return isAlive ? (
    <div className="over-panel-place" style={{ [side!]: inset.x, [end!]: inset.y }}>
      <section
        className="copied-item over-panel"
        aria-label={t('panelOn')}
        style={{ zoom: scale, maxHeight: height / scale }}
      >
        <Engraving />
        <div>
          <LastItem view={view} texts={texts} />
        </div>
        <div>
          <Rates view={view} texts={texts} />
        </div>
        {before.length > 0 ? (
          <div>
            <p className="panel-head">
              <b>{t('panelBefore')}</b>
              {view.isDearestFirst ? (
                <span className="panel-quiet">{t('panelDearest')}</span>
              ) : null}
            </p>
            <ul>
              {before.map((one) => (
                <BeforeRow key={one.card.id} of={one} texts={texts} />
              ))}
            </ul>
          </div>
        ) : null}
        <div>
          <NextPoint next={view.next} texts={texts} />
        </div>
        <p className="panel-quiet panel-closes">{t('panelCloses', { keys: view.shortcut })}</p>
      </section>
    </div>
  ) : null
}
