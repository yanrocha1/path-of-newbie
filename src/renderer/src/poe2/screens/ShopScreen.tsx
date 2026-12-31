import { useCallback, useEffect } from 'react'
import { isDone, type ShoppingList } from '../../../../shared/poe2/shopping'
import { useAiCanAnswer } from '../atlas/ask-ai'
import { askInConversation } from '../chat/ask-in-conversation'
import { useText } from '../i18n/use-text'
import { LastValues } from '../last-values/LastValues'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { FoundSteps } from '../improve/FoundSteps'
import { findImprovements, isImproveOpen, useImprove } from '../improve/improve-store'
import { BuyingList } from '../shopping/BuyingList'
import { useShopPlace } from '../shopping/shop-place'
import { ShopMenu } from '../shopping/ShopMenu'
import { useShopping } from '../shopping/shopping-store'
import { Showcase } from '../shopping/Showcase'
import { WeakestPiece } from '../shopping/WeakestPiece'
import { useDialog } from '../shell/dialog'
import { Button } from '../system/Button'
import { emberOf } from '../system/Titled'

/** All bought and seen on: there is nothing left to do with it. */
const isOver = (list: ShoppingList): boolean =>
  isDone(list) && list.pieces.every(({ isWorn }) => isWorn)

/** The last values, over the tab. */
function useValues(): () => void {
  const { t } = useText()
  const { open } = useDialog()
  const isAsked = useShopPlace((state) => state.showsValues)
  const show = useCallback(() => open({ title: t('lastValues'), body: <LastValues /> }), [open, t])
  useEffect(() => {
    if (isAsked) {
      useShopPlace.setState({ showsValues: false })
      show()
    }
  }, [isAsked, show])
  return show
}

/** The example has no pieces of anybody: only the way to begin. */
function OfExample({ menu }: { menu: React.ReactNode }): React.JSX.Element {
  const { t } = useText()
  const [title, ember] = emberOf(t('shop'))
  return (
    <Showcase title={title} ember={ember ?? undefined} text={t('shopEmpty')} menu={menu}>
      <div className="im-acts">
        <Button kind="main" symbol="chat" onClick={() => askInConversation(t('shopStartAsk'))}>
          {t('shopStart')}
        </Button>
      </div>
    </Showcase>
  )
}

/** One big thing at a time: the piece to buy, of the list made in the conversation, or the one that
 *  most holds the character back, as the engine measured it. Nothing here is an example. */
export function ShopScreen(): React.JSX.Element {
  const { list: kept, isRead } = useShopping()
  const { t } = useText()
  const isReal = usePoe2Preferences((state) => state.character === 'build')
  const withoutAi = !useAiCanAnswer()
  const showValues = useValues()
  const list = isReal && kept && !isOver(kept) ? kept : null
  const { state: improve } = useImprove()
  const isOpen = useImprove(isImproveOpen)
  const hasAnswer = improve.status === 'ready' || improve.status === 'working'
  const show = (isShown: boolean) => (): void => useImprove.setState({ isOpen: isShown })
  const menu = (
    <>
      {!isReal ? null : isOpen ? (
        <Button onClick={show(false)}>{t('foundPieces')}</Button>
      ) : (
        <Button onClick={hasAnswer ? show(true) : findImprovements}>{t('foundAsk')}</Button>
      )}
      <ShopMenu list={list} withoutAi={withoutAi} onValues={showValues} />
    </>
  )
  if (isReal && !isRead) {
    // Main says in a moment whether there is a list.
    return <Showcase title={t('shop')} />
  }
  if (isReal && isOpen) {
    return <FoundSteps state={improve} menu={menu} />
  }
  return list ? (
    <BuyingList list={list} menu={menu} />
  ) : isReal ? (
    <WeakestPiece withoutAi={withoutAi} menu={menu} />
  ) : (
    <OfExample menu={menu} />
  )
}
