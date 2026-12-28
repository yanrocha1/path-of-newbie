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
import { useDialog } from '../shell/dialog'
import { MoreMenu, type MoreItem } from '../system/MoreMenu'
import { sayAmount, sayMoney, sayNeed } from './shopping-words'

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
    <section className="im-money">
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
}): React.JSX.Element {
  const { list, withoutAi, onValues } = props
  const { t } = useText()
  const { open } = useDialog()
  const hasValues = useLastValues((state) => state.values.length > 0)
  const money: MoreItem[] = list
    ? [
        {
          symbol: 'shop',
          name: t('improveMoney'),
          onPress: () => open({ title: t('improveMoney'), body: <Money list={list} /> })
        }
      ]
    : []
  const begin: MoreItem[] =
    list || withoutAi
      ? []
      : [
          {
            symbol: 'chat',
            name: t('shopStart'),
            onPress: () => askInConversation(t('shopStartAsk'))
          }
        ]
  const values: MoreItem[] = hasValues
    ? [{ symbol: 'list', name: t('lastValues'), onPress: onValues }]
    : []
  return (
    <>
      <PathMark />
      <MoreMenu name={t('improveMore')} items={[...money, ...begin, ...values]} />
    </>
  )
}
