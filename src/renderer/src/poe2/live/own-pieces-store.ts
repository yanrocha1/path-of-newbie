import { create } from 'zustand'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2Attributes } from '../../../../shared/poe2/engine'
import {
  NO_PIECES,
  type JewelSlot,
  type LastPut,
  type OwnPieces,
  type OwnPlace,
  type OwnSlot,
  type PiecesGiven,
  type PiecesMoved,
  type WeaponPass,
  type WornPiece
} from '../../../../shared/poe2/live'

/** The question of which character is being played, among those left for later. */
export const WHO = 'who'

/** The pieces the person said they wear. Copying an item in the game once never changes this. */
export const useOwnPieces = create<{
  pieces: OwnPieces
  /** Grows with each change: a piece may change and keep its name. */
  change: number
  /** The copied item that was just put on, and where, while its card is there. */
  worn: { readonly card: string; readonly slot: OwnPlace } | null
  /** What that left in its place, which is all its Undo takes back. */
  last: LastPut | null
  /** What an Undo could not put back, and the card it was pressed on. */
  notBack: { readonly card: string | null; readonly names: readonly string[] } | null
  /** What the person said they wear while the app does not know which character they play: it is kept
   *  once they say, or the game does. */
  waiting: { readonly card: string; readonly done: (isKept: boolean) => void } | null
  /** The question about whose the pieces are that the person left for later. */
  later: string | null
  /** The last change of character the person was told of. */
  seenChange: string | null
}>(() => ({
  pieces: NO_PIECES,
  change: 0,
  worn: null,
  last: null,
  notBack: null,
  waiting: null,
  later: null,
  seenChange: null
}))

function take(pieces: OwnPieces): void {
  const { pieces: before, waiting, later } = useOwnPieces.getState()
  const isSame = before.whose === pieces.whose && before.character === pieces.character
  useOwnPieces.setState(({ change }) => ({
    pieces,
    change: change + 1,
    // What was just put on is of the character before.
    ...(isSame ? {} : { worn: null, last: null, later: later === WHO ? null : later })
  }))
  if (waiting && pieces.whose !== 'unsure') {
    waiting.done(true)
  }
}

/** The person will say later which character it is: what they were about to keep is not kept. */
export function answerLater(about: string): void {
  useOwnPieces.getState().waiting?.done(false)
  useOwnPieces.setState({ later: about })
}

export function watchOwnPieces(): () => void {
  const { poe2Live } = window.api
  const stop = poe2Live.onPiecesChanged(take)
  void poe2Live.getPieces().then(
    (pieces) => take(pieces ?? NO_PIECES),
    (error: unknown) => console.error('[poe2] the worn pieces did not answer', error)
  )
  return stop
}

/** The character on the screen. */
const shownNow = (): string | null => useOwnPieces.getState().pieces.character

/** The attributes the game shows, or null for the estimate again. False when they could not be kept. */
export async function sayAttributes(said: Poe2Attributes | null): Promise<boolean> {
  try {
    const isKept = await window.api.poe2Live.sayAttributes(said, shownNow())
    if (isKept) {
      // Every number of the person is measured again.
      useOwnPieces.setState(({ change }) => ({ change: change + 1 }))
    }
    return isKept
  } catch (error) {
    console.error('[poe2] the attributes were not kept', error)
    return false
  }
}

/** False when it could not be kept, or the game showed another character just then. Main sends the
 *  change itself. */
export async function wearPieces(pieces: readonly WornPiece[]): Promise<boolean> {
  try {
    const of = shownNow()
    const { whose, character } = await window.api.poe2Live.wear(pieces, of)
    if (whose === 'unsure' || character !== of) {
      return false
    }
    return true
  } catch (error) {
    console.error('[poe2] the piece was not kept', error)
    return false
  }
}

export async function undoWear(): Promise<boolean> {
  try {
    await window.api.poe2Live.undoWear(shownNow())
    useOwnPieces.setState({ worn: null })
    return true
  } catch (error) {
    console.error('[poe2] the piece was not taken back', error)
    return false
  }
}

/** Long enough to be read. */
const NOT_BACK_MS = 12_000
let unsaid: ReturnType<typeof setTimeout> | undefined

/** Only what was just put on or taken out, whatever changed since. Pressed twice, it takes back once. */
export async function undoLast(): Promise<boolean> {
  const { last, worn } = useOwnPieces.getState()
  if (!last) {
    return false
  }
  useOwnPieces.setState({ last: null })
  try {
    const { notBack: names } = await window.api.poe2Live.undoWear(shownNow(), last)
    useOwnPieces.setState({
      worn: null,
      notBack: names ? { card: worn?.card ?? null, names } : null
    })
    clearTimeout(unsaid)
    unsaid = setTimeout(() => useOwnPieces.setState({ notBack: null }), NOT_BACK_MS)
    return true
  } catch (error) {
    console.error('[poe2] the piece was not taken back', error)
    useOwnPieces.setState({ last })
    return false
  }
}

/** The jewel leaves its socket, until this is undone. */
export async function takeJewelOut(slot: JewelSlot): Promise<boolean> {
  try {
    const of = shownNow()
    const { character, jewels } = await window.api.poe2Live.takeOff([slot], of)
    // The game may have shown another character just then, and nothing changed.
    if (character !== of || jewels.some((one) => one.slot === slot)) {
      return false
    }
    useOwnPieces.setState({ worn: null, last: { slot, text: null } })
    return true
  } catch (error) {
    console.error('[poe2] the jewel was not taken out', error)
    return false
  }
}

/** Every place goes back to the build's pieces, until this is undone. */
export async function takeAllOff(): Promise<boolean> {
  const { worn, character } = useOwnPieces.getState().pieces
  try {
    await window.api.poe2Live.takeOff(
      worn.map(({ slot }) => slot),
      character
    )
    useOwnPieces.setState({ worn: null })
    return true
  } catch (error) {
    console.error('[poe2] the pieces were not taken off', error)
    return false
  }
}

/** They wear nothing in these places: the app stops asking for a piece of them. */
export async function sayBare(slots: readonly OwnSlot[]): Promise<void> {
  try {
    await window.api.poe2Live.sayBare(slots, shownNow())
  } catch (error) {
    console.error('[poe2] the empty places were not kept', error)
  }
}

/** Resolves once the app knows which character it is for: at once, most of the time. */
function whoIsKnown(card: string): Promise<boolean> {
  const { pieces, waiting } = useOwnPieces.getState()
  if (pieces.whose !== 'unsure') {
    return Promise.resolve(true)
  }
  waiting?.done(false)
  return new Promise((resolve) => {
    const done = (isKnown: boolean): void => {
      useOwnPieces.setState({ waiting: null })
      resolve(isKnown)
    }
    useOwnPieces.setState({ waiting: { card, done } })
  })
}

export async function wearCopied(
  card: Pick<CopiedItemCard, 'id' | 'text'>,
  slot: OwnPlace
): Promise<boolean> {
  const pieces = [{ slot, text: card.text }]
  if (useOwnPieces.getState().pieces.whose === 'unsure') {
    // Main keeps nothing then, but brings the question to the front of the game.
    void wearPieces(pieces)
  }
  const done = (await whoIsKnown(card.id)) && (await wearPieces(pieces))
  if (done) {
    useOwnPieces.setState({ worn: { card: card.id, slot }, last: { slot, text: card.text } })
  }
  return done
}

/** The item was just kept in one place and is in another of its kind. */
export async function rightPlace(card: CopiedItemCard, slot: OwnSlot): Promise<boolean> {
  const { worn } = useOwnPieces.getState()
  const of = shownNow()
  if (worn?.card !== card.id) {
    return false
  }
  try {
    const piece = { slot: worn.slot, text: card.text }
    const { character, worn: now } = await window.api.poe2Live.rightPlace(piece, slot, of)
    if (character !== of || useOwnPieces.getState().worn !== worn) {
      return false
    }
    const { name, base } = card.head
    if (!now.some((one) => one.slot === slot && one.name === name && one.base === base)) {
      // Another piece took its place since then: main moved nothing, and it is kept nowhere.
      useOwnPieces.setState({ worn: null })
      return false
    }
    useOwnPieces.setState({ worn: { card: card.id, slot }, last: { slot, text: card.text } })
    return true
  } catch (error) {
    console.error('[poe2] the piece did not change its place', error)
    return false
  }
}

/** The weapons go to the other set in one change, and nothing takes their places. */
export async function passToSet(passes: readonly WeaponPass[]): Promise<boolean> {
  const { worn: last } = useOwnPieces.getState()
  const of = shownNow()
  try {
    const { character, worn } = await window.api.poe2Live.passWeapons(passes, of)
    const isThere = ({ to, text }: WeaponPass): boolean =>
      worn.some((one) => one.slot === to && one.text === text)
    if (character !== of || !passes.every(isThere)) {
      return false
    }
    const now = passes.find(({ slot }) => slot === last?.slot)
    if (last && now) {
      useOwnPieces.setState({
        worn: { card: last.card, slot: now.to },
        last: { slot: now.to, text: now.text }
      })
    }
    return true
  } catch (error) {
    console.error('[poe2] the weapons did not change their set', error)
    return false
  }
}

/** Where the person says the item is: of one just kept, that is its right place; of one the app already
 *  had, it is one more of them. */
export function wearThere(card: CopiedItemCard, slot: OwnSlot): Promise<boolean> {
  const { kept, id } = card
  if (kept?.is === 'kept' ? !kept.already : useOwnPieces.getState().worn?.card === id) {
    return rightPlace(card, slot)
  }
  return wearCopied(card, slot)
}

/** Main kept it when the item was copied twice: here it can be undone, while the same character is on
 *  the screen. */
export function keptByCopying({ id, text, kept }: CopiedItemCard): void {
  if (kept?.is === 'kept' && !kept.already && kept.character === shownNow()) {
    useOwnPieces.setState({
      worn: { card: id, slot: kept.slot },
      last: { slot: kept.slot, text }
    })
  }
}

/** Those of every character; `undoWear` right after puts them back. */
export async function forgetPieces(): Promise<boolean> {
  try {
    await window.api.poe2Live.forgetPieces()
    useOwnPieces.setState({ worn: null })
    return true
  } catch (error) {
    console.error('[poe2] the pieces were not forgotten', error)
    return false
  }
}

export async function givePieces(given: PiecesGiven): Promise<boolean> {
  try {
    await window.api.poe2Live.givePieces(given)
    return true
  } catch (error) {
    console.error('[poe2] the pieces were not given to a character', error)
    return false
  }
}

export async function movePieces(moved: PiecesMoved): Promise<boolean> {
  try {
    await window.api.poe2Live.movePieces(moved)
    return true
  } catch (error) {
    console.error('[poe2] the pieces were not passed to the other character', error)
    return false
  }
}
