import {
  blockFor,
  blockStarts,
  isDone,
  leftOf,
  NEEDS,
  piecesOfBlock,
  RESISTANCES,
  USUAL_INTERVAL,
  type Balance,
  type ShoppingList
} from '../../../../shared/poe2/shopping'
import { askInConversation } from '../chat/ask-in-conversation'
import { useBuild } from '../build/current-build'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { LastValues } from '../last-values/LastValues'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { PathMark } from '../paths/PathMark'
import { PieceForSale, PieceRow } from '../shopping/ShoppingPieces'
import { useShopping } from '../shopping/shopping-store'
import { joined, sayAmount, sayMoney, sayNeed, sayNews, sayPlace } from '../shopping/shopping-words'
import { ScreenTitle } from './screen-parts'
import { ClassArt } from '../art/ClassArt'
import '../styles/poe2-panels.css'
import '../styles/poe2-shopping.css'

/** The level block to buy for, by the stages of the build and the level of the person. */
function useBlock(list: ShoppingList | null) {
  const build = useBuild((state) => state.build)
  const level = useShownCharacter()?.level ?? null
  if (!build || level === null) {
    return null
  }
  const starts = blockStarts(build, list?.every ?? USUAL_INTERVAL)
  const block = blockFor(starts, level, list && isDone(list) ? list.block : null)
  const before = block ? (starts.findLast((at) => at < block.at) ?? 1) : 1
  return (
    block && { ...block, places: piecesOfBlock(build, block, before).map(({ place }) => place) }
  )
}

/** The elemental resistances always, and of the rest only what is missing. */
function BalanceLines({ balance }: { balance: Balance }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { has, asks } = balance
  const shown = NEEDS.filter(
    (need) => RESISTANCES.some((one) => one === need) || has[need] < asks[need]
  )
  return (
    <ul className="shop-balance">
      {shown.map((need) => {
        const slack = has[need] - asks[need]
        return (
          <li key={need} data-short={slack < 0 || undefined}>
            <Icon name={need} size={20} />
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

function Empty(): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const block = useBlock(null)
  const places = block?.places ?? []
  return (
    <div className="shop-empty">
      <p>
        {block && places.length > 0
          ? t('shopEmptyBlock', {
              level: block.at,
              places: joined(
                places.map((place) => sayPlace(place, texts).toLowerCase()),
                texts
              )
            })
          : t('shopEmpty')}
      </p>
      <button
        type="button"
        className="primary"
        onClick={() => askInConversation(t('shopStartAsk'))}
      >
        {t('shopStart')}
        <Icon name="chat" inherit />
      </button>
    </div>
  )
}

function Listed({ list }: { list: ShoppingList }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const failed = useShopping((state) => state.failed)
  const block = useBlock(list)
  const { currency, pieces, balance } = list
  const forSale = pieces.filter(({ status, offer }) => status === 'waiting' && offer)
  const rest = pieces.filter((one) => !forSale.includes(one))
  const done = isDone(list)
  const isSpent = leftOf(list) !== list.budget
  const news = sayNews(list, texts)
  const next = done && block ? ` ${t('shopNextBlock', { level: block.at })}` : ''
  const said = failed ? t('shopFailed') : done ? `${t('shopDone')}${next}` : news
  return (
    <div className="shop-list">
      <section className="shop-money">
        <small>{t(isSpent ? 'shopLeft' : 'shopYouHave')}</small>
        <strong>{sayMoney(leftOf(list), currency, texts)}</strong>
        {isSpent ? (
          <span className="muted">
            {t('shopOf', { total: sayMoney(list.budget, currency, texts) })}
          </span>
        ) : null}
      </section>
      {balance ? <BalanceLines balance={balance} /> : null}
      <p className="shop-news" role="status">
        {said}
      </p>
      <div className="shop-now">
        {forSale.map((piece, at) => (
          <PieceForSale
            key={piece.place}
            piece={piece}
            offer={piece.offer!}
            currency={currency}
            isFirst={at === 0}
            number={forSale.length > 1 ? at + 1 : null}
          />
        ))}
        {forSale.length > 0 ? null : done ? (
          <button
            type="button"
            className="secondary"
            onClick={() => askInConversation(t('shopNewAsk'))}
          >
            {t('shopNew')}
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            onClick={() => askInConversation(t('shopReadyAsk'))}
          >
            {t('shopReady')}
            <Icon name="find" inherit />
          </button>
        )}
      </div>
      {rest.length > 0 ? (
        <section className="shop-rest">
          <div className="ruled">
            <h3>{list.block === null ? t('shop') : t('shopBlock', { level: list.block })}</h3>
            <i />
          </div>
          <ol className="shop-pieces">
            {rest.map((piece) => (
              <PieceRow key={piece.place} piece={piece} currency={currency} />
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}

/** The list made in the conversation, for the build on the screens. Nothing in it is an example: without
 *  a list there is only the way to begin one. */
export function ShopScreen(): React.JSX.Element {
  const { t } = useText()
  const character = useShownCharacter()
  const { list, isRead } = useShopping()
  const isReal = usePoe2Preferences((state) => state.character === 'build')
  const shown = isReal ? list : null
  return (
    <div className="screen shop-screen">
      <ClassArt character={character} />
      <ScreenTitle name={t('shop')} beside={<PathMark />} />
      {shown ? <Listed list={shown} /> : isRead || !isReal ? <Empty /> : null}
      <LastValues />
    </div>
  )
}
