import { ipcMain } from 'electron'
import {
  isPiecesGiven,
  isJewelSlot,
  isOwnSlot,
  isPiecesMoved,
  OWN_SLOTS,
  POE2_LIVE_CHANNELS,
  type OwnPieces,
  type OwnPlace
} from '../../../shared/poe2/live'
import type { LiveDesk } from './live-desk-type'
import { onlyApp, quietly } from './live-ipc-guards'
import { socketsOf } from './own-jewels'
import type { ownPieces } from './own-pieces'
import { isWornPiece } from './piece-piles'
import type { Righted } from './worn-places'

/** Every place of the body, and more sockets than anybody has. */
const MOST_AT_ONCE = OWN_SLOTS.length + 40

/** The pieces the person says they wear. `told` tells everybody what they are now. */
export function registerPiecesHandlers({
  desk,
  pieces,
  told,
  showApp
}: {
  readonly desk: LiveDesk
  readonly pieces: ReturnType<typeof ownPieces>
  readonly told: (righted?: Righted) => Promise<OwnPieces>
  readonly showApp: () => void
}): void {
  /** What was pressed is about the character on the screen then: the game may have shown another one
   *  a moment before, and nothing of that one may change. */
  const isStill = (raw: unknown): boolean => {
    if (raw !== null && typeof raw !== 'string') {
      throw new Error('Blocked by Path of Newbie: invalid character')
    }
    const who = desk.who()
    return raw === (who.is === 'character' ? who.key : null)
  }
  /** A socket given back in the game a moment before takes nothing. */
  const isThere = (slot: OwnPlace): boolean =>
    !isJewelSlot(slot) || socketsOf(desk.own()).includes(slot)
  ipcMain.handle(POE2_LIVE_CHANNELS.wear, async (event, raw: unknown, of: unknown) => {
    onlyApp(event)
    if (
      !Array.isArray(raw) ||
      raw.length === 0 ||
      raw.length > MOST_AT_ONCE ||
      !raw.every(isWornPiece)
    ) {
      throw new Error('Blocked by Path of Newbie: invalid piece')
    }
    const isSame = isStill(of)
    if (desk.who().is === 'unsure') {
      // Nothing is kept until they say which character it is, and the question may be behind the game.
      if (desk.state().characters.length > 0) {
        showApp()
      }
      return quietly(pieces.state())
    }
    if (!isSame || !raw.every(({ slot }) => isThere(slot))) {
      return quietly(pieces.state())
    }
    const where = await quietly(pieces.wear(raw))
    return told(where ? { text: raw[0]!.text, where } : undefined)
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.undoWear, async (event, of: unknown) => {
    onlyApp(event)
    if (!isStill(of)) {
      return quietly(pieces.state())
    }
    await quietly(pieces.undo())
    return told()
  })
  ipcMain.handle(
    POE2_LIVE_CHANNELS.rightPlace,
    async (event, raw: unknown, to: unknown, of: unknown, isAlone: unknown) => {
      onlyApp(event)
      if (!isWornPiece(raw) || !isWornPiece({ slot: to, text: raw.text }) || isJewelSlot(to)) {
        throw new Error('Blocked by Path of Newbie: invalid piece')
      }
      if (!isStill(of)) {
        return quietly(pieces.state())
      }
      const where = await quietly(pieces.rightPlace(raw, to as OwnPlace, isAlone === true))
      return told(where ? { text: raw.text, where } : undefined)
    }
  )
  ipcMain.handle(POE2_LIVE_CHANNELS.takeOff, async (event, raw: unknown, of: unknown) => {
    onlyApp(event)
    const slots = [...new Set(Array.isArray(raw) ? raw : [])].filter(
      (slot): slot is OwnPlace => isOwnSlot(slot) || isJewelSlot(slot)
    )
    if (!Array.isArray(raw) || slots.length === 0 || slots.length !== raw.length) {
      throw new Error('Blocked by Path of Newbie: invalid place')
    }
    if (!isStill(of)) {
      return quietly(pieces.state())
    }
    await quietly(pieces.takeOff(slots))
    return told()
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.givePieces, async (event, raw: unknown) => {
    onlyApp(event)
    if (!isPiecesGiven(raw)) {
      throw new Error('Blocked by Path of Newbie: invalid owner')
    }
    await quietly(pieces.give(raw))
    return told()
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.movePieces, async (event, raw: unknown) => {
    onlyApp(event)
    if (!isPiecesMoved(raw)) {
      throw new Error('Blocked by Path of Newbie: invalid move')
    }
    await quietly(pieces.move(raw))
    return told()
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.forgetPieces, async (event) => {
    onlyApp(event)
    await quietly(pieces.forgetAll())
    return told()
  })
}
