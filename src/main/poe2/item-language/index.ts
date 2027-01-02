import type { ItemInEnglish } from '../../../shared/poe2/copied-item'
import {
  portugueseItems,
  type PortugueseItems
} from '../../../shared/poe2/copied-item/portuguese-item'
import { unknownLines } from '../../../shared/poe2/copied-item/english-lines'
import { linesInPortuguese } from '../../../shared/poe2/copied-item/line-in-portuguese'
import { namesInEnglish, type NamesInEnglish } from '../../../shared/poe2/trade-tools'

// Without types to check: it is big and written by a script.
const DATA = import.meta.glob<{ default: unknown }>('./data/portuguese.json')

const readData = async (): Promise<PortugueseItems> =>
  (await DATA['./data/portuguese.json']!()).default as PortugueseItems

let reader: Promise<(text: string) => ItemInEnglish> | null = null
let names: Promise<NamesInEnglish> | null = null
let back: Promise<(line: string) => string | null> | null = null

const load = async (): Promise<(text: string) => ItemInEnglish> => portugueseItems(await readData())

/** For what the AI writes in Portuguese, only read when it was not understood in English. */
export function portugueseNames(): Promise<NamesInEnglish> {
  names ??= readData().then(namesInEnglish)
  names.catch(() => {
    names = null
  })
  return names
}

/** Lines of the trade site, for who plays in Portuguese. One with no sure translation stays as it was. */
export async function saidInPortuguese(lines: readonly string[]): Promise<readonly string[]> {
  if (lines.length === 0) {
    return lines
  }
  back ??= readData().then(linesInPortuguese)
  try {
    const say = await back
    return lines.map((line) => say(line) ?? line)
  } catch (error) {
    back = null
    console.error('[poe2] the lines of the ads stayed in English', error)
    return lines
  }
}

let unknown: Promise<(text: string) => readonly string[]> | null = null

/** What no sentence of the game has, in an item in English. Only read when the first jewel comes. */
export async function unknownIn(text: string): Promise<readonly string[]> {
  unknown ??= readData().then(unknownLines)
  try {
    return (await unknown)(text)
  } catch (error) {
    unknown = null
    throw error
  }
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
