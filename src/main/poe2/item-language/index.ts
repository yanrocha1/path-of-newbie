import type { ItemInEnglish } from '../../../shared/poe2/copied-item'
import {
  portugueseItems,
  type PortugueseItems
} from '../../../shared/poe2/copied-item/portuguese-item'
import { namesInEnglish, type NamesInEnglish } from '../../../shared/poe2/trade-tools'

// Without types to check: it is big and written by a script.
const DATA = import.meta.glob<{ default: unknown }>('./data/portuguese.json')

const readData = async (): Promise<PortugueseItems> =>
  (await DATA['./data/portuguese.json']!()).default as PortugueseItems

let reader: Promise<(text: string) => ItemInEnglish> | null = null
let names: Promise<NamesInEnglish> | null = null

const load = async (): Promise<(text: string) => ItemInEnglish> => portugueseItems(await readData())

/** For what the AI writes in Portuguese, only read when it was not understood in English. */
export function portugueseNames(): Promise<NamesInEnglish> {
  names ??= readData().then(namesInEnglish)
  names.catch(() => {
    names = null
  })
  return names
}

/** Only read when the first item in Portuguese comes: who plays in English never pays for it. */
export async function itemInEnglish(text: string): Promise<ItemInEnglish> {
  reader ??= load()
  try {
    return (await reader)(text)
  } catch (error) {
    // The next copy tries again.
    reader = null
    throw error
  }
}
