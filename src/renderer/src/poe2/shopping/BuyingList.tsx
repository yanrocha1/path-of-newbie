import { useMemo, useState } from 'react'
import { fileSlot } from '../../../../shared/poe2/build/build-view'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import {
  isDone,
  OFFER_NUMBERS,
  type Offer,
  type OfferNumber,
  type ShoppingList,
  type ShoppingPiece
} from '../../../../shared/poe2/shopping'
import { ownArt } from '../build/piece-art'
import { askInConversation } from '../chat/ask-in-conversation'
import type { TextKey } from '../i18n/texts'
import { useExplosionName } from '../build/damage-skill'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { PieceDrawing, PLACE_KIND, PlaceSilhouette } from '../shell/PieceFigure'
import { Button } from '../system/Button'
import { PieceFrame } from '../system/PieceFrame'
import { ListRow } from '../system/Rows'
import { emberOf } from '../system/Titled'
import { swapTitle, thePiece } from './improve-words'
import { markPiece, useShopping } from './shopping-store'
import { sayMoney, sayNews, sayPlace, sayStatus } from './shopping-words'
import { Showcase, SideTable } from './Showcase'
import { useBlock } from './use-block'

const SLOT_OF = Object.fromEntries(
  ITEM_SLOTS.map((slot) => [fileSlot({ weaponSet: 1 }, slot), slot])
) as Record<ShoppingPiece['place'], ItemSlot>
const LABELS = {
  damage: 'damageShort',
  explosion: 'damageShort',
  life: 'life',
  shield: 'shieldShort',
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  chaos: 'chaos'
} as const satisfies Record<OfferNumber, TextKey>
const PERCENT: readonly OfferNumber[] = ['fire', 'cold', 'lightning', 'chaos']
const MOST_NUMBERS = 4

/** The very item of an offer; before there is one, only its kind. */
function useFigure(piece: ShoppingPiece | undefined) {
  return useMemo(() => {
    if (!piece) {
      return undefined
    }
    const { offer, status } = piece
    const slot = SLOT_OF[piece.place]
    const isShown = status === 'waiting' || status === 'bought'
    const head = offer && isShown ? headOfItem(offer.text) : null
    const kind = head?.kind ?? PLACE_KIND[slot]
    const silhouette = <PlaceSilhouette slot={slot} kind={kind} empty={false} />
    return {
      kind,
      drawing: head ? <PieceDrawing art={ownArt(head)}>{silhouette}</PieceDrawing> : silhouette
    }
  }, [piece])
}

function Changes({ offer }: { offer: Offer }): React.JSX.Element | null {
  const { t, n } = useText()
  const explosionName = useExplosionName()
  const say = (id: OfferNumber, value: number): string =>
    PERCENT.includes(id) ? `${n(value)}%` : n(value)
  const lines = OFFER_NUMBERS.flatMap((id) => {
    const [was, is] = [offer.before[id], offer.after[id]]
    return was === undefined || is === undefined || was === is
      ? []
      : [
          {
            name: id === 'explosion' ? explosionName : t(LABELS[id]),
            now: say(id, was),
            after: say(id, is),
            turn: is > was ? ('better' as const) : ('worse' as const)
          }
        ]
  }).slice(0, MOST_NUMBERS)
  return (
    <SideTable
      title={t('improveChanges')}
      heads={[t('improveNow'), t('improveThen')]}
      lines={lines}
    />
  )
}

/** The same three things to do with every link, in the big piece and in the lines of a set. */
function OfferButtons(props: {
  piece: ShoppingPiece
  offer: Offer
  isBig?: boolean
}): React.JSX.Element {
  const { piece, offer, isBig } = props
  const texts = useText()
  const { t } = texts
  const place = sayPlace(piece.place, texts)
  const mark = (as: 'bought' | 'gone') => markPiece({ place: piece.place, offer: offer.id, as })
  const gone = async (): Promise<void> => {
    if (await mark('gone')) {
      askInConversation(t('shopGoneAsk', { place }))
    }
  }
  const named = (key: TextKey): string | undefined => (isBig ? undefined : `${t(key)}: ${place}`)
  return (
    <div className="im-acts">
      <Button
        kind={isBig ? 'main' : 'word'}
        symbol={isBig ? 'openOutside' : undefined}
        aria-label={named('shopOpen')}
        onClick={() => openOutside(offer.link)}
      >
        {t('shopOpen')}
      </Button>
      <Button
        kind={isBig ? 'plain' : 'word'}
        symbol={isBig ? 'accept' : undefined}
        aria-label={named('shopBought')}
        onClick={() => void mark('bought')}
      >
        {t('shopBought')}
      </Button>
      <Button kind="word" aria-label={named('shopGone')} onClick={() => void gone()}>
        {t(isBig ? 'shopGone' : 'improveSold')}
      </Button>
    </div>
  )
}

/** The piece whose link the person has: how much, what it changes, and what they did with it. */
function ForSale(props: {
  piece: ShoppingPiece
  offer: Offer
  currency: string
}): React.JSX.Element {
  const { piece, offer, currency } = props
  const texts = useText()
  const { t } = texts
  return (
    <>
      <p className="im-price">
        <b>{sayMoney(offer.amount, offer.currency, texts)}</b>
        {offer.currency === currency ? null : (
          <span>≈ {sayMoney(offer.cost, currency, texts)}</span>
        )}
        <span>{sayStatus(piece, currency, texts)}</span>
      </p>
      <Changes offer={offer} />
      <p className="im-old">{t('shopOldPiece', { what: piece.old })}</p>
      <OfferButtons piece={piece} offer={offer} isBig />
    </>
  )
}

/** Another piece of a set, still for sale: its place in the order, its price and its own buttons. */
function SaleRow(props: {
  piece: ShoppingPiece
  offer: Offer
  order: number
  currency: string
  onPress: () => void
}): React.JSX.Element {
  const { piece, offer, order, currency, onPress } = props
  const texts = useText()
  const place = sayPlace(piece.place, texts)
  const figure = useFigure(piece)
  return (
    <>
      <ListRow
        order={order}
        picture={<PieceFrame name={place} picture={figure?.drawing} size="small" />}
        title={place}
        text={`${offer.name} · ${sayStatus(piece, currency, texts)}`}
        aside={
          <>
            <b>{sayMoney(offer.amount, offer.currency, texts)}</b>
            {offer.currency === currency ? null : (
              <span>≈ {sayMoney(offer.cost, currency, texts)}</span>
            )}
          </>
        }
        onPress={onPress}
      />
      <li className="im-row-acts">
        <OfferButtons piece={piece} offer={offer} />
      </li>
    </>
  )
}

/** Any other piece of the plan, with what is left to do with it. */
function Row(props: {
  piece: ShoppingPiece
  currency: ShoppingList['currency']
}): React.JSX.Element {
  const { piece, currency } = props
  const texts = useText()
  const { t } = texts
  const { status, offer, isWorn, mayWear } = piece
  const figure = useFigure(piece)
  const place = sayPlace(piece.place, texts)
  const said = sayStatus(piece, currency, texts)
  const isToCopy = status === 'bought' && !isWorn
  const act =
    isToCopy && offer
      ? {
          said: t('shopUndo'),
          run: () => void markPiece({ place: piece.place, offer: offer.id, as: 'waiting' })
        }
      : status === 'gone'
        ? {
            said: t('shopAnother'),
            run: () => askInConversation(t('shopAnotherAsk', { place }))
          }
        : null
  return (
    <ListRow
      picture={<PieceFrame name={place} picture={figure?.drawing} size="small" />}
      title={act ? `${place} · ${said}` : place}
      text={
        isToCopy
          ? [offer && `${offer.name}.`, t(mayWear === false ? 'shopKeepOld' : 'shopCopyIt')]
              .filter(Boolean)
              .join(' ')
          : (status === 'bought' || status === 'waiting') && offer
            ? offer.name
            : piece.what
      }
      aside={
        act ? (
          <Button kind="word" aria-label={`${act.said}: ${place}`} onClick={act.run}>
            {act.said}
          </Button>
        ) : (
          <span>{said}</span>
        )
      }
    />
  )
}

/** The list made in the conversation: the piece to buy now, and the others in their order. */
export function BuyingList(props: {
  list: ShoppingList
  menu: React.ReactNode
}): React.JSX.Element {
  const { list, menu } = props
  const texts = useText()
  const { t } = texts
  const failed = useShopping((state) => state.failed)
  const block = useBlock(list)
  const [wanted, setWanted] = useState<ShoppingPiece['place'] | null>(null)
  const { currency, pieces } = list
  const forSale = pieces.filter(({ status, offer }) => status === 'waiting' && offer)
  const done = isDone(list)
  const big =
    forSale.find(({ place }) => place === wanted) ??
    forSale[0] ??
    pieces.find(({ status }) => status === 'planned' || status === 'gone')
  const figure = useFigure(big ?? pieces[0])
  const rows = pieces
    .filter((piece) => piece !== big)
    .map((piece) =>
      forSale.includes(piece) ? (
        <SaleRow
          key={piece.place}
          piece={piece}
          offer={piece.offer!}
          order={forSale.indexOf(piece) + 1}
          currency={currency}
          onPress={() => setWanted(piece.place)}
        />
      ) : (
        <Row key={piece.place} piece={piece} currency={currency} />
      )
    )
  const rest = {
    title: done
      ? list.block === null
        ? t('improveOthers')
        : t('shopBlock', { level: list.block })
      : t(big && big !== (forSale[0] ?? big) ? 'improveOthers' : 'improveAfter'),
    rows
  }
  const note = done ? null : sayNews(list, texts)
  const trouble = failed ? (
    <p className="im-old" role="alert">
      {t('shopFailed')}
    </p>
  ) : null
  if (!big) {
    const [title, ember] = emberOf(t('improveDoneTitle'))
    return (
      <Showcase
        title={title}
        ember={ember ?? undefined}
        text={block ? t('shopNextBlock', { level: block.at }) : undefined}
        figure={figure}
        menu={menu}
        rest={rest}
      >
        <div className="im-acts">
          <Button kind="main" onClick={() => askInConversation(t('shopNewAsk'))}>
            {t('shopNew')}
          </Button>
        </div>
        {trouble}
      </Showcase>
    )
  }
  const isForSale = big.status === 'waiting' && big.offer !== null
  const [title, ember] = swapTitle(
    isForSale ? 'improveBuy' : 'improveNextTitle',
    thePiece(SLOT_OF[big.place], null, texts),
    texts
  )
  return (
    <Showcase
      above={
        !isForSale
          ? big.what
          : forSale.length > 1
            ? `${forSale.indexOf(big) + 1} · ${big.offer!.name}`
            : big.offer!.name
      }
      title={title}
      ember={ember}
      text={big.why}
      figure={figure}
      menu={menu}
      note={note}
      picked={wanted}
      rest={rows.length > 0 ? rest : undefined}
    >
      {isForSale ? (
        <ForSale piece={big} offer={big.offer!} currency={currency} />
      ) : (
        <>
          <p className="im-price">
            <span>{sayStatus(big, currency, texts)}</span>
          </p>
          <div className="im-acts">
            <Button kind="main" symbol="find" onClick={() => askInConversation(t('shopReadyAsk'))}>
              {t('shopReady')}
            </Button>
          </div>
        </>
      )}
      {trouble}
    </Showcase>
  )
}
