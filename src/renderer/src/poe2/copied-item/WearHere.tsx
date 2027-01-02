import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { useText } from '../i18n/use-text'
import { undoLast, useOwnPieces, wearCopied, wearThere } from '../live/own-pieces-store'
import { placeJewel } from '../live/own-jewels'
import { useJewelWords } from '../live/own-jewels-view'
import { jewelNote } from '../live/jewel-note'
import { sayNotBack } from '../tree/SocketBox'
import { WearCopied } from '../live/WearCopied'
import { PiecesOwner, usePiecesOwner, WhoPlays } from '../live/WhosePieces'
import { useLastCopied } from './last-copied'

/** How the person says, in the app's own window, that they wear a copied item. */
export function WearHere({ card }: { card: CopiedItemCard }): React.JSX.Element {
  const texts = useText()
  const worn = useOwnPieces((state) => state.worn)
  const waiting = useOwnPieces((state) => state.waiting?.card)
  const jewels = useJewelWords(card.id)
  const notBack = useOwnPieces((state) => state.notBack)
  const owner = usePiecesOwner()
  // Opened from the list, the item does not say that its equal is in the other hand: its card does.
  const equal = useLastCopied(({ card: last }) =>
    last?.id === card.id && last.kept?.is === 'kept' && last.kept.slot === worn?.slot
      ? last.kept.equal
      : undefined
  )
  return waiting === card.id ? (
    <span className="copied-wear" role="group" aria-label={texts.t('piecesWho')}>
      {texts.t('piecesWho')} <WhoPlays />
    </span>
  ) : (
    <WearCopied
      key={card.id}
      card={card}
      texts={texts}
      worn={worn?.card === card.id ? worn.slot : null}
      equal={equal}
      owner={owner}
      goesTo={<PiecesOwner words="wearFor" />}
      onWear={(slot) => void wearCopied(card, slot)}
      onUndo={() => void undoLast()}
      onJewel={() => void placeJewel(card)}
      note={notBack?.card === card.id ? sayNotBack(notBack.names, texts) : jewelNote(jewels, texts)}
      onRight={(slot) => void wearThere(card, slot)}
    />
  )
}
