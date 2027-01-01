import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { Paid } from '../../../shared/poe2/shopping/paid-for'

export type PaidFor = (text: string) => Promise<Paid | null>

/** Says on the card what the person paid for the item, once that is read. */
export const sayingPaid =
  (outside: {
    readonly of: PaidFor | undefined
    readonly card: () => CopiedItemCard | null
    readonly show: (card: CopiedItemCard) => void
  }) =>
  ({ id, text }: CopiedItemCard): void => {
    outside
      .of?.(text)
      .then((paid) => {
        const card = outside.card()
        if (paid && card?.id === id) {
          outside.show({ ...card, paid })
        }
      })
      .catch((error: unknown) => console.error('[poe2] what was paid was not read', error))
  }
