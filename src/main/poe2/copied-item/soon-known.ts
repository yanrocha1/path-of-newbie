import {
  headOfItem,
  jewelByItself,
  whatItGives,
  type CopiedHead,
  type CopiedItemCard
} from '../../../shared/poe2/copied-item'
import { isJewelSlot, placesFor, type JewelSlot, type WornPiece } from '../../../shared/poe2/live'

/** Most answers come before this, and a card that changes twice is harder to read. */
const SOON_MS = 400

/** What is sure of a copied item before it is measured: what its own lines give, and the one piece of
 *  the person it is about to be compared with. With two of them, which one is not known yet. */
export function soonKnown(
  text: string,
  { kind }: Pick<CopiedHead, 'kind'>,
  worn: readonly WornPiece[],
  /** The jewel sockets the person has. */
  sockets: readonly JewelSlot[] = []
): CopiedItemCard['soon'] | null {
  const places: readonly string[] = placesFor(kind)
  const [piece, another] = worn.filter(({ slot }) =>
    kind === 'jewel' ? isJewelSlot(slot) : places.includes(slot)
  )
  // With an empty socket the jewel takes the place of no other.
  const hasRoom = kind === 'jewel' && sockets.some((socket) => socket !== piece?.slot)
  if (!piece || another || hasRoom) {
    return null
  }
  const { name, base } = headOfItem(piece.text)
  const against = [name, base].filter(Boolean).join(', ')
  if (kind !== 'jewel') {
    return { against, gives: whatItGives(text) }
  }
  const { reasons, alone } = jewelByItself(text)
  return { against, gives: reasons, ...(alone.more && { more: alone.more }) }
}

/** Says it only of an item that takes long, and never once there is an answer. */
export function sayingSoon(desk: {
  readonly of:
    | ((text: string, head: CopiedHead) => Promise<CopiedItemCard['soon'] | null>)
    | undefined
  readonly card: () => CopiedItemCard | null
  readonly show: (card: CopiedItemCard) => void
}) {
  return ({ id, text, head }: CopiedItemCard, signal: AbortSignal): void => {
    const timer = setTimeout(() => {
      desk
        .of?.(text, head)
        .then((soon) => {
          const card = desk.card()
          if (soon && !signal.aborted && card?.id === id && card.result === null) {
            desk.show({ ...card, soon })
          }
        })
        .catch((error: NodeJS.ErrnoException) =>
          console.error('[poe2] what is known of the item was not read', error.code)
        )
    }, SOON_MS)
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  }
}
