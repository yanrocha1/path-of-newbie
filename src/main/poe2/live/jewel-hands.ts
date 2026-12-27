import { randomUUID } from 'node:crypto'
import { headOfItem, isUnidentified, type CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { JewelSlot, OwnPieces, WornPiece } from '../../../shared/poe2/live'
import { takeTurn } from '../access/once-per-request'
import { jewelTool, setJewelTool } from './jewel-tool'
import type { LiveDesk } from './live-desk-type'
import { mayTellAi } from './live-telling'
import { countedPieces, socketsOf } from './own-jewels'
import type { ownPieces } from './own-pieces'

type Pieces = ReturnType<typeof ownPieces>
type Wish = { readonly slot: JewelSlot; readonly text: string | null }
type Asked = Wish & { readonly id: string; readonly owner: string; readonly before: string }
type Done = {
  readonly id: string
  readonly owner: string
  readonly before: string
  readonly after: string
}

/** The person's jewels, for what they ask the AI to do with them. */
export type JewelHands = {
  /** Null while the AI may know nothing of the person, or nobody knows who is playing. */
  readonly look: () => Promise<{
    readonly sockets: readonly JewelSlot[]
    readonly texts: readonly WornPiece[]
  } | null>
  /** The jewel they copied last. */
  readonly copied: () => string | null
  /** At once, or waiting for their yes. */
  readonly change: (wish: Wish, isAtOnce: boolean) => Promise<string | null>
}

const textIn = (texts: readonly WornPiece[], slot: JewelSlot): string | null =>
  texts.find((one) => one.slot === slot)?.text ?? null

/** The pieces, also telling what the AI did, and the hands that do it. */
export function withJewelHands(
  desk: Pick<LiveDesk, 'own' | 'pointsOf' | 'state'>,
  own: Pieces,
  told: () => Promise<unknown>
) {
  let copied: string | null = null
  let asked: Asked | null = null
  let done: Done | null = null

  async function standing(owner: string | null): Promise<Pick<OwnPieces, 'byAi' | 'asked'>> {
    const texts = await own.texts()
    const now = JSON.stringify(texts)
    if (asked && asked.before !== now) {
      // They said yes, or changed something else meanwhile, and then it is asked no longer.
      const isYes = asked.owner === owner && textIn(texts, asked.slot) === asked.text
      done = isYes ? { ...asked, after: now } : done
      asked = null
    }
    const isStanding = done?.owner === owner && (now === done?.after || now === done?.before)
    return {
      ...(asked && { asked: { id: asked.id, slot: asked.slot, text: asked.text } }),
      ...(done && isStanding && { byAi: { id: done.id, isUndone: now === done.before } })
    }
  }

  const hands: JewelHands = {
    look: async () =>
      mayTellAi(desk.state()) && own.whose() !== null
        ? { sockets: socketsOf(desk.own()), texts: await own.texts() }
        : null,
    copied: () => copied,
    change: async ({ slot, text }, isAtOnce) => {
      const owner = own.whose()
      if (owner === null || !socketsOf(desk.own()).includes(slot)) {
        return null
      }
      const id = randomUUID()
      const before = JSON.stringify(await own.texts())
      // The game may have shown another character while this was read.
      if (own.whose() !== owner || !socketsOf(desk.own()).includes(slot)) {
        return null
      }
      if (isAtOnce) {
        await (text === null ? own.takeOff([slot]) : own.wear([{ slot, text }]))
        done = { id, owner, before, after: JSON.stringify(await own.texts()) }
        asked = null
      } else {
        asked = { id, owner, slot, text, before }
      }
      await told()
      return id
    }
  }
  setJewelTool(jewelTool({ hands, takeTurn: (sessionId) => takeTurn(sessionId, 'jewel') }))
  return {
    pieces: {
      ...own,
      state: async (): Promise<OwnPieces> => ({
        ...(await own.state()),
        ...(await standing(own.whose()))
      })
    },
    counted: countedPieces(desk, own),
    hands,
    noted: (card: CopiedItemCard | null): void => {
      if (card && headOfItem(card.text).kind === 'jewel' && !isUnidentified(card.text)) {
        copied = card.text
      }
    }
  }
}
