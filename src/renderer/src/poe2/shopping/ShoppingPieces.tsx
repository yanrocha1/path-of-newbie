import { useMemo } from 'react'
import {
  OFFER_NUMBERS,
  type Offer,
  type OfferNumber,
  type ShoppingList,
  type ShoppingPiece
} from '../../../../shared/poe2/shopping'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { askInConversation } from '../chat/ask-in-conversation'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import type { ItemKind } from '../build/item-look'
import { ownArt } from '../build/piece-art'
import { Icon } from '../shell/Icon'
import { ItemIcon } from '../shell/ItemIcon'
import { PieceDrawing } from '../shell/PieceFigure'
import { markPiece } from './shopping-store'
import { sayMoney, sayPlace, sayStatus } from './shopping-words'

const KIND_OF: Readonly<Record<ShoppingPiece['place'], ItemKind>> = {
  'Weapon 1': 'mace',
  'Weapon 2': 'focus',
  Helmet: 'helmet',
  'Body Armour': 'body',
  Gloves: 'gloves',
  Boots: 'boots',
  Belt: 'belt',
  Amulet: 'amulet',
  'Ring 1': 'ring',
  'Ring 2': 'ring',
  'Flask 1': 'lifeFlask',
  'Flask 2': 'manaFlask',
  'Charm 1': 'charm',
  'Charm 2': 'charm',
  'Charm 3': 'charm'
}
const LABELS = {
  damage: 'damageShort',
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
function PieceSymbol(props: {
  place: ShoppingPiece['place']
  offer: Offer | null
  size: number
}): React.JSX.Element {
  const { place, offer, size } = props
  const head = useMemo(() => offer && headOfItem(offer.text), [offer])
  const icon = <ItemIcon kind={head?.kind ?? KIND_OF[place]} size={size} />
  return head ? (
    <i className="shop-symbol">
      <PieceDrawing art={ownArt(head)}>{icon}</PieceDrawing>
    </i>
  ) : (
    icon
  )
}

function Changes({ offer }: { offer: Offer }): React.JSX.Element | null {
  const { t, n } = useText()
  const changed = OFFER_NUMBERS.flatMap((id) => {
    const [was, is] = [offer.before[id], offer.after[id]]
    return was === undefined || is === undefined || was === is ? [] : [{ id, was, is }]
  }).slice(0, MOST_NUMBERS)
  const say = (id: OfferNumber, value: number): string =>
    PERCENT.includes(id) ? `${n(value)}%` : n(value)
  return changed.length > 0 ? (
    <ul className="shop-changes">
      {changed.map(({ id, was, is }) => (
        <li key={id} data-change={is > was ? 'gain' : 'loss'}>
          <Icon name={id} size={18} />
          {t(LABELS[id])}
          <b>
            {say(id, was)} → {say(id, is)}
          </b>
        </li>
      ))}
    </ul>
  ) : null
}

/** The piece whose link the person has: the one big thing of the tab. */
export function PieceForSale(props: {
  piece: ShoppingPiece
  offer: Offer
  currency: string
  /** Only one has the main button. */
  isFirst: boolean
  /** In a set, the links go in this order. */
  number: number | null
}): React.JSX.Element {
  const { piece, offer, currency, isFirst, number } = props
  const texts = useText()
  const { t } = texts
  const place = sayPlace(piece.place, texts)
  const mark = (as: 'bought' | 'gone') => markPiece({ place: piece.place, offer: offer.id, as })
  const gone = async (): Promise<void> => {
    if (await mark('gone')) {
      askInConversation(t('shopGoneAsk', { place }))
    }
  }
  const isOther = offer.currency !== currency
  return (
    <article className="shop-offer" aria-label={place}>
      <header>
        <PieceSymbol place={piece.place} offer={offer} size={32} />
        <div>
          <small>
            {number === null ? place : `${number} · ${place}`} · {sayStatus(piece, currency, texts)}
          </small>
          <h2>{offer.name}</h2>
        </div>
        <b className="shop-price">
          {sayMoney(offer.amount, offer.currency, texts)}
          {isOther ? <small>≈ {sayMoney(offer.cost, currency, texts)}</small> : null}
        </b>
      </header>
      <Changes offer={offer} />
      <p>{piece.why}</p>
      <p className="muted">{t('shopOldPiece', { what: piece.old })}</p>
      <div className="buttons">
        <button
          type="button"
          className={isFirst ? 'primary' : 'secondary'}
          onClick={() => openOutside(offer.link)}
        >
          {t('shopOpen')}
          <Icon name="openOutside" inherit />
        </button>
        <button type="button" className="secondary" onClick={() => void mark('bought')}>
          {t('shopBought')}
        </button>
        <button type="button" className="quiet" onClick={() => void gone()}>
          {t('shopGone')}
        </button>
      </div>
    </article>
  )
}

/** Every other piece of the plan, in its order: one line each. */
export function PieceRow({
  piece,
  currency
}: {
  piece: ShoppingPiece
  currency: ShoppingList['currency']
}): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const { status, offer, isWorn, mayWear } = piece
  const place = sayPlace(piece.place, texts)
  const isToCopy = status === 'bought' && !isWorn
  return (
    <li className="shop-piece" data-status={status}>
      <PieceSymbol place={piece.place} offer={status === 'bought' ? offer : null} size={26} />
      <span>
        <b>{place}</b>
        <small>{status === 'bought' && offer ? offer.name : piece.what}</small>
        {isToCopy ? <small className="shop-tell">{t('shopCopyIt')}</small> : null}
        {isToCopy && mayWear === false ? (
          <small className="shop-tell">{t('shopKeepOld')}</small>
        ) : null}
      </span>
      <span className="shop-status">{sayStatus(piece, currency, texts)}</span>
      {isToCopy && offer ? (
        <button
          type="button"
          className="quiet"
          aria-label={`${t('shopUndo')}: ${place}`}
          onClick={() => void markPiece({ place: piece.place, offer: offer.id, as: 'waiting' })}
        >
          {t('shopUndo')}
        </button>
      ) : null}
      {status === 'gone' ? (
        <button
          type="button"
          className="action"
          aria-label={`${t('shopAnother')}: ${place}`}
          onClick={() => askInConversation(t('shopAnotherAsk', { place }))}
        >
          {t('shopAnother')}
        </button>
      ) : null}
    </li>
  )
}
