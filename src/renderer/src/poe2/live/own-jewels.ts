import { useMemo } from 'react'
import { create } from 'zustand'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import { isUnidentified, jewelItem, type CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { jewelSlot, socketOf, type OwnPieces } from '../../../../shared/poe2/live'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { PlayingJewels, SocketNews } from '../../../../shared/poe2/windows/playing-jewels'
import type { PlayingAct, SocketAct } from '../../../../shared/poe2/windows/playing-acts'
import { treeIn } from '../../../../shared/poe2/build/build-view'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive as useCharacter } from '../playing/live-character'
import { useTreeView } from '../tree/tree-view'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { itemName } from '../game-tip/item-tip'
import { useGameWords } from '../game-tip/use-game-words'
import { useTipWriter } from '../game-tip/use-tip-view'
import { showPanel, useShellPlace } from '../shell/shell-place'
import { treeOf, useTreeData } from '../tree/use-tree-data'
import { useLive } from './live-store'
import { takeJewelOut, undoWear, useOwnPieces, wearCopied } from './own-pieces-store'

/** It ends alone: a jewel copied much later is of another matter. */
const WAIT_MS = 5 * 60_000
const RECENT_MS = 3 * 60_000
const NEWS_MS = 12_000
/** Copied twice in a row, it is still the same jewel and not a second one. */
const TWICE_MS = 2_500

type Jewel = { readonly id: string; readonly text: string; readonly name: string }

type State = {
  readonly open: { readonly socket: number; readonly waits: 'empty' | 'swap' | null } | null
  readonly choosing: Jewel | null
  readonly recent: Jewel | null
  readonly news: { readonly is: SocketNews; readonly name: string; readonly of: string } | null
}
const NOTHING: State = { open: null, choosing: null, recent: null, news: null }

/** The socket the person opened, the jewel that looks for one, and what came of it. */
export const useJewels = create<State>(() => NOTHING)

const timers: Partial<Record<'wait' | 'recent' | 'news', ReturnType<typeof setTimeout>>> = {}
function after(what: keyof typeof timers, ms: number, then: () => void): void {
  clearTimeout(timers[what])
  timers[what] = setTimeout(then, ms)
}

function tell(is: SocketNews, { name, id }: Pick<Jewel, 'name' | 'id'>): void {
  useJewels.setState({ news: { is, name, of: id } })
  after('news', NEWS_MS, () => useJewels.setState({ news: null }))
}

function open(socket: number, waits: 'empty' | 'swap' | null): void {
  useJewels.setState({ open: { socket, waits }, choosing: null })
  after('wait', WAIT_MS, closeSocket)
}

export function closeSocket(): void {
  clearTimeout(timers.wait)
  useJewels.setState({ open: null, choosing: null })
}

/** Only those the character has: one the tree does not have yet is never offered. */
const socketsAmong = (
  tree: Poe2CompactTree | null | undefined,
  taken: readonly number[] | null | undefined
): readonly number[] => (taken ?? []).filter((id) => tree?.nodes[String(id)]?.kind === 'jewel')

const socketsNow = async (): Promise<readonly number[]> =>
  socketsAmong(TREE_NOW && (await treeOf(TREE_NOW)), useLive.getState().state?.character?.taken)

const textIn = (socket: number): string | undefined =>
  useOwnPieces.getState().pieces.jewels.find(({ slot }) => slot === jewelSlot(socket))?.text

const sameText = (one: string | undefined, other: string): boolean =>
  one?.trim().replaceAll('\r\n', '\n') === other.trim().replaceAll('\r\n', '\n')

/** Of some uniques the person may have two that read the same. */
const mayRepeat = (text: string): boolean => /^Limited to: (?:[2-9]|\d{2,})/m.test(text)

const jewelOf = ({ id, text, head }: CopiedItemCard): Jewel => {
  const { name, base } = head.said ?? head
  return { id, text, name: name ?? base ?? '' }
}

/** In its socket; with others still empty, the wait goes on to the next. */
async function put(jewel: Jewel, socket: number, waits: 'empty' | 'swap' | null): Promise<void> {
  if (isUnidentified(jewel.text)) {
    tell('unidentified', jewel)
    return
  }
  if (useOwnPieces.getState().pieces.whose === 'unsure') {
    tell('who', jewel)
  }
  const isKept = await wearCopied(jewel, jewelSlot(socket))
  if (!isKept) {
    tell('failed', jewel)
    return
  }
  const { open: now } = useJewels.getState()
  tell('placed', jewel)
  // One after another, without beginning again at each socket.
  const next =
    waits === 'empty'
      ? (await socketsNow()).find((one) => one !== socket && textIn(one) === undefined)
      : undefined
  if (now && now.socket !== socket) {
    return
  }
  if (next === undefined || !now) {
    closeSocket()
  } else {
    open(next, 'empty')
  }
}

let last: { readonly text: string; readonly at: number } | null = null
/** One at a time: a second copy waits for the first to be in its socket. */
let turn: Promise<void> = Promise.resolve()

async function onCopied(card: CopiedItemCard): Promise<void> {
  if (card.head.kind !== 'jewel') {
    return
  }
  const jewel = jewelOf(card)
  const isAgain = last !== null && sameText(last.text, card.text) && Date.now() - last.at < TWICE_MS
  last = { text: card.text, at: Date.now() }
  const { open: asked } = useJewels.getState()
  if (isUnidentified(card.text)) {
    if (asked?.waits) {
      tell('unidentified', jewel)
    }
    return
  }
  if (!asked?.waits) {
    useJewels.setState({ recent: jewel })
    after('recent', RECENT_MS, () => useJewels.setState({ recent: null }))
    return
  }
  const { jewels } = useOwnPieces.getState().pieces
  const sockets = await socketsNow()
  const isIn = jewels.some(
    ({ slot, text }) => sockets.includes(socketOf(slot)!) && sameText(text, card.text)
  )
  if (isIn) {
    const isOneMore = mayRepeat(card.text) && !isAgain
    if (!isOneMore) {
      if (!isAgain) {
        tell('elsewhere', jewel)
      }
      return
    }
  }
  if (sockets.includes(asked.socket)) {
    const kept = put(jewel, asked.socket, asked.waits)
    // Until the person says who is playing, the next copy does not wait for it.
    await (useOwnPieces.getState().pieces.whose === 'unsure' ? undefined : kept)
  }
}

let seen: string | null = null
useCopiedItem.subscribe(({ state }) => {
  const card = state?.card
  if (card && card.id !== seen) {
    seen = card.id
    turn = turn
      .then(() => onCopied(card))
      .catch((error: unknown) => console.error('[poe2] the jewel found no socket', error))
  }
})
const wornKey = ({ worn, jewels }: OwnPieces): string => JSON.stringify([worn, jewels])

/** Another character has other sockets. */
useOwnPieces.subscribe(({ pieces }, { pieces: before }) => {
  if (pieces.character !== before.character && pieces.whose !== 'unsure') {
    closeSocket()
    useJewels.setState({ news: null })
  }
  // Its Undo takes back the last change, which is now another one.
  const { news } = useJewels.getState()
  if (news && (news.is === 'placed' || news.is === 'out') && wornKey(pieces) !== wornKey(before)) {
    useJewels.setState({ news: null })
  }
})

/** The Playing tab shows them, unless its tree is of a build that is not theirs or of an older game. */
function showSockets(): void {
  const { build } = useBuild.getState()
  const version = build && treeIn(build, build.sets.activeTreeIndex)?.treeVersion
  const isTheirs =
    usePoe2Preferences.getState().character === 'build' &&
    version === TREE_NOW &&
    !useCharacter.getState().game?.elsewhere
  useTreeView.setState({ mine: true })
  useShellPlace.setState({ tab: isTheirs ? 'playing' : 'tree', view: 'tabs', chatting: false })
  showPanel()
}

/** "I'm wearing it", of a jewel: straight to the one empty socket, or the person chooses it. */
export async function placeJewel(card: CopiedItemCard): Promise<void> {
  const jewel = jewelOf(card)
  const sockets = await socketsNow()
  const empty = sockets.filter((one) => textIn(one) === undefined)
  if (isUnidentified(card.text)) {
    tell('unidentified', jewel)
  } else if (sockets.length === 0) {
    tell('no-socket', jewel)
  } else if (!mayRepeat(card.text) && sockets.some((one) => sameText(textIn(one), card.text))) {
    // Another socket would take it out of its own.
    tell('elsewhere', jewel)
  } else if (empty.length === 1) {
    await put(jewel, empty[0]!, null)
  } else {
    useJewels.setState({ open: null, choosing: jewel, news: null })
    after('wait', WAIT_MS, closeSocket)
    showSockets()
  }
}

/** What the person presses on a socket. */
export async function actOnSocket(name: SocketAct, socket: number): Promise<void> {
  if (!(await socketsNow()).includes(socket)) {
    return
  }
  const { choosing, recent } = useJewels.getState()
  const isEmpty = textIn(socket) === undefined
  switch (name) {
    case 'playing-socket':
      return choosing ? put(choosing, socket, null) : open(socket, isEmpty ? 'empty' : null)
    case 'playing-socket-swap':
      return open(socket, 'swap')
    case 'playing-socket-recent':
      return recent ? put(recent, socket, isEmpty ? 'empty' : 'swap') : undefined
    case 'playing-socket-empty': {
      const text = textIn(socket)
      const item = text === undefined ? null : jewelItem(jewelSlot(socket), text)
      if (item && (await takeJewelOut(jewelSlot(socket)))) {
        tell('out', item)
        open(socket, 'empty')
      } else if (item) {
        tell('failed', item)
      }
    }
  }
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
      void undoWear()
      return true
    default:
      return false
  }
}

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
export function useJewelWords(card: string): Pick<PlayingJewels, 'choosing' | 'news'> {
  const { choosing, news } = useJewels()
  return {
    ...(choosing?.id === card && { choosing: choosing.name }),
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
        tip: write({ kind: 'item', item, worn: true })
      })),
    [mine, words, write]
  )
  return useMemo(() => {
    const isOpen = asked !== null && sockets.includes(asked.socket)
    const isRecentFree =
      recent !== null &&
      (mayRepeat(recent.text) || !mine.some(({ text }) => sameText(text, recent.text)))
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
      ...(choosing && { choosing: choosing.name }),
      ...(news && { news })
    }
  }, [sockets, mine, held, asked, choosing, recent, news, isOff])
}
