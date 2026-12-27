import { useEffect, useState } from 'react'
import type { LastValue } from '../../../../shared/poe2/copied-item'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { Drawing } from '../copied-item/CopiedItem'
import { sayServes } from '../copied-item/serves-words'
import { useText } from '../i18n/use-text'
import { CoinLine } from '../prices/CoinLine'
import { otherCoins, shortValue } from '../prices/price-words'
import { RuledTitle } from '../screens/Panel'
import { useDialog } from '../shell/dialog'
import { KeptValue } from './KeptValue'
import { useLastValues } from './last-values-store'
import { sayAge } from './value-age'
import '../styles/poe2-last-values.css'

const SHORT = 3
const MINUTE = 60_000

/** So that "5 min ago" does not stay so. */
function useEachMinute(): void {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), MINUTE)
    return () => clearInterval(timer)
  }, [])
}

function ValueRow({ of }: { of: LastValue }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { open } = useDialog()
  const { card, at } = of
  const value = shortValue(card, texts)
  const others = otherCoins(card, texts)
  const { name } = card.head.said ?? card.head
  const said = name ?? t('copiedUnnamed')
  return (
    <button
      type="button"
      className="panel-row last-value"
      title={t('valueOpen', { name: said })}
      onClick={() => open({ title: t('lastValues'), body: <KeptValue id={card.id} /> })}
    >
      <Drawing head={card.head} about={card.about} />
      <span>
        <b>{said}</b>
        {value ? <span className="value">{value}</span> : null}
        {others ? <CoinLine key={others.full} coins={others} /> : null}
        {card.serves ? <span className="serves">{sayServes(card.serves, texts)}</span> : null}
      </span>
      <small>{sayAge(at, texts)}</small>
    </button>
  )
}

const isOfNow = ({ league }: LastValue): boolean => league === CURRENT_TRADE_LEAGUE

/** The last items that had a value or serve another build: a few of this league, and the rest one press away. */
export function LastValues(): React.JSX.Element | null {
  const { t, n } = useText()
  const values = useLastValues((state) => state.values)
  const [isOpen, setOpen] = useState(false)
  useEachMinute()
  if (values.length === 0) {
    return null
  }
  const ofNow = values.filter(isOfNow)
  const shown = isOpen ? ofNow : ofNow.slice(0, SHORT)
  const others = [...new Set(values.filter((one) => !isOfNow(one)).map(({ league }) => league))]
  const hasMore = values.length > Math.min(ofNow.length, SHORT)
  return (
    <section className="last-values" aria-label={t('lastValues')}>
      <RuledTitle
        end={
          hasMore ? (
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
              {isOpen ? t('valuesFewer') : t('valuesAll', { n: n(values.length) })}
            </button>
          ) : null
        }
      >
        {t('lastValues')}
      </RuledTitle>
      {shown.map((value) => (
        <ValueRow key={value.card.id} of={value} />
      ))}
      {isOpen
        ? others.map((league) => (
            <div key={league} role="group" aria-label={t('valuesOf', { league })}>
              <h4>{t('valuesOf', { league })}</h4>
              {values
                .filter((one) => one.league === league)
                .map((value) => (
                  <ValueRow key={value.card.id} of={value} />
                ))}
            </div>
          ))
        : null}
    </section>
  )
}
