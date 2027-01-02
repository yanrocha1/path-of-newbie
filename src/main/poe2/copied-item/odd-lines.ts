import type { CopiedItemCard } from '../../../shared/poe2/copied-item'

/** Where a jewel goes hangs on what it does, and the engine only tells much later what it does not know:
 *  the card says it has such a line as soon as it is looked up. */
export const sayingOdd =
  (desk: {
    /** The lines of an item in English that none of the game's sentences has. */
    readonly of: ((text: string) => Promise<readonly string[]>) | undefined
    readonly card: () => CopiedItemCard | null
    readonly show: (card: CopiedItemCard) => void
  }) =>
  async (text: string): Promise<void> => {
    const id = desk.card()?.id
    const lines = await desk.of?.(text).catch((error: unknown) => {
      console.error('[poe2] the lines of the jewel were not looked up', error)
      return ['']
    })
    const card = desk.card()
    if (lines && lines.length > 0 && card && card.id === id) {
      desk.show({ ...card, hasOddLines: true })
    }
  }
