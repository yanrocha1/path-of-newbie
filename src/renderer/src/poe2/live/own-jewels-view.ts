import { useMemo } from 'react'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import { jewelItem } from '../../../../shared/poe2/copied-item'
import { socketOf } from '../../../../shared/poe2/live'
import { mayHaveMore } from '../../../../shared/poe2/live/jewel-place'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { itemName } from '../game-tip/item-tip'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipWriter } from '../game-tip/use-tip-view'
import { useTreeData } from '../tree/use-tree-data'
import { useLive } from './live-store'
import { actOnSocket, closeSocket, sameText, socketsAmong, useJewels } from './own-jewels'
import { undoLast, useOwnPieces } from './own-pieces-store'

export type SocketedJewel = {
  readonly socket: number
  readonly item: Poe2BuildItem
  readonly text: string
  readonly drawn: readonly string[]
}

/** The sockets the person has taken, and the jewels they told are there. */
export function useSocketed(): {
  readonly sockets: readonly number[]
  readonly mine: readonly SocketedJewel[]
} {
  const taken = useLive(({ state }) => state?.character?.taken ?? null)
  const jewels = useOwnPieces(({ pieces }) => pieces.jewels)
  const tree = useTreeData(taken ? TREE_NOW : null)
  return useMemo(() => {
    const sockets = socketsAmong(tree, taken)
    return {
      sockets,
      mine: jewels.flatMap(({ slot, text }) => {
        const socket = socketOf(slot)!
        const item = jewelItem(slot, text)
        return sockets.includes(socket)
          ? [{ socket, item, text, drawn: [item.name, item.base] }]
          : []
      })
    }
  }, [tree, taken, jewels])
}

/** What the card of this item says of it. */
export function useJewelWords(card: string): Pick<PlayingJewels, 'choosing' | 'asks' | 'news'> {
  const { choosing, news } = useJewels()
  return {
    ...(choosing?.id === card && { choosing: choosing.name, asks: choosing.asks }),
    ...(news?.of === card && { news })
  }
}

/** The same as every window that shows the tree needs it. */
export function useJewelsView(): PlayingJewels {
  const { sockets, mine } = useSocketed()
  const { open: asked, choosing, recent, news } = useJewels()
  const isOff = useCopiedItem(({ state }) => state?.on !== true || state.broken === true)
  const words = useGameWords()
  const write = useTipWriter()
  const held = useMemo(
    () =>
      mine.map(({ socket, item, drawn }) => ({
        socket,
        drawn,
        name: itemName(item, { words }),
        tip: write({ kind: 'item', item, worn: true, mine: true })
      })),
    [mine, words, write]
  )
  return useMemo(() => {
    const isOpen = asked !== null && sockets.includes(asked.socket)
    const isRecentFree =
      recent !== null &&
      (mayHaveMore(recent.text) || !mine.some(({ text }) => sameText(text, recent.text)))
    return {
      sockets,
      mine: held,
      ...(isOpen && {
        open: {
          socket: asked.socket,
          waits: asked.waits !== null,
          ...(isRecentFree && { recent: recent.name })
        }
      }),
      ...(isOff && { off: true }),
      ...(choosing && { choosing: choosing.name, asks: choosing.asks }),
      ...(news && { news })
    }
  }, [sockets, mine, held, asked, choosing, recent, news, isOff])
}

/** False for what is not of the jewels. */
export function actOnJewels(act: PlayingAct): boolean {
  switch (act.name) {
    case 'playing-socket':
    case 'playing-socket-swap':
    case 'playing-socket-recent':
    case 'playing-socket-empty':
      void actOnSocket(act.name, act.id)
      return true
    case 'playing-socket-close':
      closeSocket()
      return true
    case 'playing-unwear':
      useJewels.setState({ news: null })
      void undoLast()
      return true
    default:
      return false
  }
}
