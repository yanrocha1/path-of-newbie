import type { PanelView } from '../../../../shared/poe2/windows/panel'
import type { Poe2Texts } from '../i18n/texts'
import { whenOf } from '../prices/price-words'
import { sayAmount } from '../prices/range-words'

/** Always at the foot of the window: what each coin is worth, and of when. */
export function PanelRates(props: {
  rates: PanelView['rates']
  shortcut: string
  texts: Poe2Texts
}): React.JSX.Element {
  const { rates, shortcut, texts } = props
  const { t } = texts
  const coins = rates
    ? [
        { one: 'Divine', worth: rates.divine / rates.chaos, other: 'Chaos' },
        { one: 'Chaos', worth: rates.chaos, other: 'Exalted' },
        { one: 'Divine', worth: rates.divine, other: 'Exalted' }
      ]
    : []
  return (
    <footer className="pn-foot">
      {rates ? (
        <dl>
          {coins.map(({ one, worth, other }) => (
            <div key={`${one} ${other}`}>
              <dt>1 {one}</dt>
              <dd>
                {sayAmount(worth, texts)} <small>{other}</small>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p>
        <span>
          {rates ? t('panelRates', { when: whenOf(rates.at, texts) }) : t('panelNoRates')}
        </span>
        <span>{t('panelCloses', { keys: shortcut })}</span>
      </p>
    </footer>
  )
}
