import {
  leftOf,
  NEEDS,
  RESISTANCES,
  type Balance,
  type ShoppingList
} from '../../../../shared/poe2/shopping'
import { askInConversation } from '../chat/ask-in-conversation'
import { useText } from '../i18n/use-text'
import { useLastValues } from '../last-values/last-values-store'
import { PathMark } from '../paths/PathMark'
import { Icon } from '../shell/Icon'
import { Menu, MenuRow } from '../system/Menu'
import { joined, sayAmount, sayMoney, sayNeed, sayPlace } from './shopping-words'
import { useBlock } from './use-block'

/** The elemental resistances always, and of the rest only what is missing. */
function BalanceLines({ balance }: { balance: Balance }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { has, asks } = balance
  const shown = NEEDS.filter(
    (need) => RESISTANCES.some((one) => one === need) || has[need] < asks[need]
  )
  return (
    <ul className="im-balance">
      {shown.map((need) => {
        const slack = has[need] - asks[need]
        return (
          <li key={need} data-short={slack < 0 || undefined}>
            <Icon name={need} />
            <span>{sayNeed(need, texts)}</span>
            <span>{t('shopHas', { n: sayAmount(need, has[need]) })}</span>
            <b>
              {slack < 0
                ? t('shopLacks', { n: sayAmount(need, -slack) })
                : slack === 0
                  ? t('shopJustRight')
                  : t('shopSlack', { n: sayAmount(need, slack) })}
            </b>
          </li>
        )
      })}
    </ul>
  )
}

function Money({ list }: { list: ShoppingList }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { currency, budget, balance } = list
  const isSpent = leftOf(list) !== budget
  return (
    <section className="im-money" aria-label={t('improveMoney')}>
      <p>
        {t(isSpent ? 'shopLeft' : 'shopYouHave')} <b>{sayMoney(leftOf(list), currency, texts)}</b>{' '}
        {isSpent ? t('shopOf', { total: sayMoney(budget, currency, texts) }) : null}
      </p>
      {balance ? <BalanceLines balance={balance} /> : null}
    </section>
  )
}

/** What the tab also does, out of sight: the money, the list, the last values and the path. */
export function ShopMenu(props: {
  list: ShoppingList | null
  withoutAi: boolean
  onValues: () => void
}): React.JSX.Element | null {
  const { list, withoutAi, onValues } = props
  const texts = useText()
  const { t } = texts
  const hasValues = useLastValues((state) => state.values.length > 0)
  const places = useBlock(null)
  if (!list && withoutAi && !hasValues) {
    return <PathMark />
  }
  return (
    <>
      <PathMark />
      <Menu name={t('improveMore')}>
        {(close) => (
          <>
            {list ? <Money list={list} /> : null}
            {list || withoutAi ? null : (
              <MenuRow
                symbol="chat"
                title={t('shopStart')}
                text={
                  places && places.places.length > 0
                    ? t('shopEmptyBlock', {
                        level: places.at,
                        places: joined(
                          places.places.map((place) => sayPlace(place, texts).toLowerCase()),
                          texts
                        )
                      })
                    : t('shopEmpty')
                }
                onPress={() => {
                  close()
                  askInConversation(t('shopStartAsk'))
                }}
              />
            )}
            {hasValues ? (
              <MenuRow
                symbol="list"
                title={t('lastValues')}
                onPress={() => {
                  close()
                  onValues()
                }}
              />
            ) : null}
          </>
        )}
      </Menu>
    </>
  )
}
