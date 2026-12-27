import path from 'node:path'
import { rm } from 'node:fs/promises'
import { shoppingListIn, type ShoppingList } from '../../../shared/poe2/shopping'
import { readText, writeWhole } from '../saved-data/held-files'

export const POE2_SHOPPING_FILE = 'poe2-shopping.json'

/** The list of each build, in the folder of that build. */
export function shoppingShelf(folder: () => Promise<string>) {
  let last: Promise<unknown> = Promise.resolve()

  const readIn = async (place: string): Promise<ShoppingList | null> => {
    try {
      return shoppingListIn(JSON.parse(await readText(path.join(place, POE2_SHOPPING_FILE))))
    } catch {
      return null
    }
  }

  return {
    read: async (): Promise<ShoppingList | null> => {
      await last
      return readIn(await folder())
    },
    /** One change at a time, each over what the one before left. `of` is the folder the change is for:
     *  another build may have come to the screens meanwhile, and this never goes to that one. */
    change: (
      alter: (list: ShoppingList | null) => ShoppingList | null,
      of?: string
    ): Promise<ShoppingList | null> => {
      const turn = last.then(async () => {
        const place = of ?? (await folder())
        const before = await readIn(place)
        const after = alter(before)
        if (after && after !== before) {
          await writeWhole(path.join(place, POE2_SHOPPING_FILE), JSON.stringify(after))
        }
        return after
      })
      last = turn.catch(() => undefined)
      return turn
    },
    clear: async (): Promise<void> => {
      await last
      await rm(path.join(await folder(), POE2_SHOPPING_FILE), { force: true })
    }
  }
}
export type ShoppingShelf = ReturnType<typeof shoppingShelf>
