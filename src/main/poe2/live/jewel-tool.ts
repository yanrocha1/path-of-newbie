import { headOfItem } from '../../../shared/poe2/copied-item'
import { sameOne } from '../../../shared/poe2/copied-item/same-one'
import { officialBase, officialUnique } from '../../../shared/poe2/build/game-names'
import {
  jewelSlot,
  jewelsOf,
  socketOf,
  type JewelSlot,
  type WornPiece
} from '../../../shared/poe2/live'
import { jewelReceipt } from '../../../shared/poe2/live/jewel-receipt'
import type { Turn } from '../access/once-per-request'
import type { FileAnswer } from '../game-files/game-files'
import type { JewelHands } from './jewel-hands'
import { mayHaveMore } from '../../../shared/poe2/live/jewel-place'

type Runner = (args: unknown, sessionId: string) => Promise<FileAnswer>
let current: Runner | null = null

export function setJewelTool(run: Runner | null): void {
  current = run
}

/** What each AI's own door calls. */
export const runJewelTool: Runner = async (args, sessionId) =>
  current ? current(args, sessionId) : { text: 'The jewels cannot be changed now.', ok: false }

type JewelWish = { readonly to: 'place' | 'take_out'; readonly slot: JewelSlot | null }

export function readJewelWish(args: unknown): JewelWish | null {
  if (typeof args !== 'object' || args === null) {
    return null
  }
  const { do: to, socket = null, ...more } = args as Record<string, unknown>
  const isKnown = to === 'place' || to === 'take_out'
  const isSocket = socket === null || (Number.isInteger(socket) && Number(socket) > 0)
  return isKnown && isSocket && Object.keys(more).length === 0
    ? { to, slot: socket === null ? null : jewelSlot(Number(socket)) }
    : null
}

/** The game's own words: a rare's name is decoration, and could say anything. */
function nameOf(text: string): string {
  const { name, base, rarity } = headOfItem(text)
  const unique = rarity === 'unique' ? officialUnique(name ?? '') : null
  return unique ?? officialBase(base ?? '') ?? officialBase(name ?? '') ?? 'Jewel'
}

/** Where the very same jewel is, unless the game lets them wear several of it. */
const placeOfSame = (
  texts: readonly WornPiece[],
  text: string,
  sockets: readonly JewelSlot[]
): JewelSlot | undefined =>
  mayHaveMore(text)
    ? undefined
    : jewelsOf(texts).find((one) => sockets.includes(one.slot) && sameOne(one.text, text))?.slot

const no = (text: string): FileAnswer => ({ text: `Nothing was changed: ${text}`, ok: false })

export function jewelTool(of: {
  readonly hands: JewelHands
  /** Null when the person has to click. */
  readonly takeTurn: (sessionId: string) => Turn | null
}): Runner {
  const { hands } = of
  return async (args, sessionId) => {
    const wish = readJewelWish(args)
    if (!wish) {
      return no('use only the words this tool lists.')
    }
    const now = await hands.look()
    if (!now) {
      return no('the app does not know which character is played, or may not tell you of it.')
    }
    const { sockets, texts } = now
    if (sockets.length === 0) {
      return no('their character has no jewel socket yet.')
    }
    const held = new Map(texts.map(({ slot, text }) => [slot, text]))
    const isPlace = wish.to === 'place'
    const meant = sockets.filter((slot) => held.has(slot) !== isPlace)
    const text = isPlace ? hands.copied() : null
    const already = text === null ? undefined : placeOfSame(texts, text, sockets)
    if (already && wish.slot === null) {
      return no(
        `they already have that jewel in socket ${socketOf(already)}. Say another socket only if they want it moved.`
      )
    }
    const slot = wish.slot ?? (meant.length === 1 ? meant[0]! : null)
    if (slot === null || !sockets.includes(slot)) {
      const said = sockets.map((one) => `${socketOf(one)}${held.has(one) ? '' : ' (empty)'}`)
      return no(`say which socket. Theirs: ${said.join(', ')}. Ask the player if it is not clear.`)
    }
    const there = held.get(slot)
    if (isPlace && text === null) {
      return no(
        'they copied no identified jewel since the app opened. Ask them to hover it in the game, in the bag or in the tree, and press Ctrl+C.'
      )
    }
    if (isPlace ? there === text : there === undefined) {
      return no('it already is like that.')
    }
    const turn = of.takeTurn(sessionId)
    const id = await hands.change({ slot, text }, turn !== null).catch((error: unknown) => {
      turn?.giveBack()
      throw error
    })
    if (id === null) {
      turn?.giveBack()
      return no('another character or tree is in play now.')
    }
    const receipt = jewelReceipt({
      id,
      to: wish.to,
      name: nameOf(text ?? there!),
      isDone: turn !== null
    })
    return {
      text: `${receipt}\n${
        turn
          ? 'DONE. The player sees one line of it here, with a "Desfazer" ("Undo") button.'
          : 'NOT CHANGED YET. The player sees a line here with a button to accept. Say in one short sentence that it waits for their yes.'
      }`,
      ok: true
    }
  }
}
