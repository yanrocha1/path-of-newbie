import { create } from 'zustand'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2Build } from '../../../../shared/poe2/build'
import {
  newerInBuild,
  NO_PIECES,
  type JewelSlot,
  type OwnPieces,
  type OwnPlace,
  type OwnSlot,
  type PiecesGiven,
  type PiecesMoved,
  type WornPiece
} from '../../../../shared/poe2/live'
import { useKeptBuilds } from '../build/kept-builds'
import { useLive } from './live-store'
import { isOfOtherBuild } from './other-build'

/** The question of which character is being played, among those left for later. */
export const WHO = 'who'

/** The pieces the person said they wear. Copying an item in the game once never changes this. */
export const useOwnPieces = create<{
  pieces: OwnPieces
  /** Grows with each change: a piece may change and keep its name. */
  change: number
  /** The copied item that was just put on, and where, while its card is there. */
  worn: { readonly card: string; readonly slot: OwnPlace } | null
  /** Places where the build, saved again, took over from the person's piece. */
  tookOver: readonly OwnSlot[]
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
  tookOver: [],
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
    // What was just put on, or gave way, is of the character before.
    ...(isSame ? {} : { worn: null, tookOver: [], later: later === WHO ? null : later })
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

/** False when it could not be kept, or the game showed another character just then. Main sends the
 *  change itself. */
export async function wearPieces(pieces: readonly WornPiece[]): Promise<boolean> {
  try {
    const of = shownNow()
    const { whose, character } = await window.api.poe2Live.wear(pieces, of)
    if (whose === 'unsure' || character !== of) {
      return false
    }
    useOwnPieces.setState({ tookOver: [] })
    return true
  } catch (error) {
    console.error('[poe2] the piece was not kept', error)
    return false
  }
}

export async function undoWear(): Promise<boolean> {
  try {
    await window.api.poe2Live.undoWear(shownNow())
    useOwnPieces.setState({ worn: null, tookOver: [] })
    return true
  } catch (error) {
    console.error('[poe2] the piece was not taken back', error)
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
    useOwnPieces.setState({ worn: null, tookOver: [] })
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
    useOwnPieces.setState({ worn: null, tookOver: [] })
    return true
  } catch (error) {
    console.error('[poe2] the pieces were not taken off', error)
    return false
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
    useOwnPieces.setState({ worn: { card: card.id, slot } })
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
    useOwnPieces.setState({ worn: { card: card.id, slot }, tookOver: [] })
    return true
  } catch (error) {
    console.error('[poe2] the piece did not change its place', error)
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
export function keptByCopying({ id, kept }: CopiedItemCard): void {
  if (kept?.is === 'kept' && !kept.already && kept.character === shownNow()) {
    useOwnPieces.setState({ worn: { card: id, slot: kept.slot }, tookOver: [] })
  }
}

/** The build's file was saved again: in each place the newest piece counts, and the person is told
 *  which of theirs gave way. Call it with the build and the set of items shown until now. */
export async function buildSavedAgain(
  before: Poe2Build,
  after: Poe2Build,
  itemSetId: string
): Promise<void> {
  // The pieces are of whoever is being played, and this build is of somebody else.
  if (isOfOtherBuild(useLive.getState().state, before, useKeptBuilds.getState().kept)) {
    return
  }
  const { pieces } = useOwnPieces.getState()
  const slots = newerInBuild(before, after, itemSetId, pieces)
  if (slots.length === 0) {
    return
  }
  try {
    await window.api.poe2Live.takeOff(slots, pieces.character)
    useOwnPieces.setState({ worn: null, tookOver: slots })
  } catch (error) {
    console.error('[poe2] the pieces of the build did not take over', error)
  }
}

/** Those of every character; `undoWear` right after puts them back. */
export async function forgetPieces(): Promise<boolean> {
  try {
    await window.api.poe2Live.forgetPieces()
    useOwnPieces.setState({ worn: null, tookOver: [] })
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
