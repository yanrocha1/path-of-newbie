import { create } from 'zustand'
import { isUnidentified, jewelItem, type CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { sameOne } from '../../../../shared/poe2/copied-item/same-one'
import { jewelSlot, socketOf, type JewelSlot, type OwnPieces } from '../../../../shared/poe2/live'
import {
  JEWEL_ASKS,
  mayHaveMore,
  placeOfJewel,
  type JewelPlace
} from '../../../../shared/poe2/live/jewel-place'
import { TREE_NOW } from '../../../../shared/poe2/live/way-ahead'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { PlayingJewels, SocketNews } from '../../../../shared/poe2/windows/playing-jewels'
import type { SocketAct } from '../../../../shared/poe2/windows/playing-acts'
import { treeIn } from '../../../../shared/poe2/build/build-view'
import { useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive as useCharacter } from '../playing/live-character'
import { useTreeView } from '../tree/tree-view'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { openTab } from '../shell/shell-place'
import { treeOf } from '../tree/use-tree-data'
import { useLive } from './live-store'
import { takeJewelOut, undoLast, useOwnPieces, wearCopied } from './own-pieces-store'

/** It ends alone: a jewel copied much later is of another matter. */
const WAIT_MS = 5 * 60_000
const RECENT_MS = 3 * 60_000
const NEWS_MS = 12_000
/** Copied twice in a row, it is still the same jewel and not a second one. */
const TWICE_MS = 2_500

type Jewel = { readonly id: string; readonly text: string; readonly name: string }

type Choosing = Jewel & {
  readonly asks: NonNullable<PlayingJewels['asks']>
  /** Where it goes as the sockets are now. Those filled since it was asked are never among them. */
  readonly again: () => Extract<JewelPlace, { is: 'ask' }> | null
}
type State = {
  readonly open: { readonly socket: number; readonly waits: 'empty' | 'swap' | null } | null
  readonly choosing: Choosing | null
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
export const socketsAmong = (
  tree: Poe2CompactTree | null | undefined,
  taken: readonly number[] | null | undefined
): readonly number[] => (taken ?? []).filter((id) => tree?.nodes[String(id)]?.kind === 'jewel')

const socketsNow = async (): Promise<readonly number[]> =>
  socketsAmong(TREE_NOW && (await treeOf(TREE_NOW)), useLive.getState().state?.character?.taken)

const textIn = (socket: number): string | undefined =>
  useOwnPieces.getState().pieces.jewels.find(({ slot }) => slot === jewelSlot(socket))?.text

const sameText = (one: string | undefined, other: string): boolean =>
  one?.trim().replaceAll('\r\n', '\n') === other.trim().replaceAll('\r\n', '\n')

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
    ({ slot, text }) => sockets.includes(socketOf(slot)!) && sameOne(text, card.text)
  )
  if (isIn) {
    const isOneMore = mayHaveMore(card.text) && !isAgain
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

/** Copied twice in a row: main put it in the tree, or only the person can say where. */
async function onKept(card: CopiedItemCard): Promise<void> {
  const { kept } = card
  if (kept?.is === 'not-kept' && JEWEL_ASKS.some((why) => why === kept.why)) {
    await placeJewel(card)
  } else if (kept?.is === 'kept' && !kept.already && card.head.kind === 'jewel') {
    tell('placed', jewelOf(card))
  }
}

let seen: string | null = null
let seenKept: string | null = null
useCopiedItem.subscribe(({ state }) => {
  const card = state?.card
  if (card?.kept && card.id !== seenKept) {
    seenKept = card.id
    turn = turn
      .then(() => onKept(card))
      .catch((error: unknown) => console.error('[poe2] the jewel found no socket', error))
  }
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
  const { choosing } = useJewels.getState()
  if (choosing && JSON.stringify(pieces.jewels) !== JSON.stringify(before.jewels)) {
    askAgain(choosing)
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
  openTab(isTheirs ? 'playing' : 'tree')
}

const asksOf = ({ why, among }: Extract<JewelPlace, { is: 'ask' }>): Choosing['asks'] => ({
  why,
  among: among.map((slot) => socketOf(slot)!)
})

/** Another jewel went in or out while the person chooses: what they were asked is answered, or is now
 *  another question. */
function askAgain(choosing: Choosing): void {
  const place = choosing.again()
  useJewels.setState({ choosing: place && { ...choosing, asks: asksOf(place) } })
  if (!place) {
    clearTimeout(timers.wait)
  }
}

function ask(
  jewel: Jewel,
  place: Extract<JewelPlace, { is: 'ask' }>,
  placeNow: () => JewelPlace
): void {
  const jewels = (): OwnPieces['jewels'] => useOwnPieces.getState().pieces.jewels
  const had = jewels()
  const again = (): ReturnType<Choosing['again']> => {
    const isNew = (slot: JewelSlot): boolean =>
      jewels().some((one) => one.slot === slot && !had.some((was) => was.text === one.text))
    const now = placeNow()
    // A socket left empty asks too: only their click puts it in, for they were about to choose.
    const next =
      now.is === 'put' ? ({ is: 'ask', why: 'which-socket', among: [now.slot] } as const) : now
    const among = next.is === 'ask' ? next.among.filter((slot) => !isNew(slot)) : []
    return next.is === 'ask' && among.length > 0 ? { ...next, among } : null
  }
  const choosing = { ...jewel, asks: asksOf(place), again }
  useJewels.setState({ open: null, choosing, news: null })
  after('wait', WAIT_MS, closeSocket)
  showSockets()
}

/** What the person just put in or took out goes back, or it says what could not. */
export async function undoJewel(): Promise<void> {
  const of = useJewels.getState().news?.of ?? ''
  useJewels.setState({ news: null })
  await undoLast()
  const { notBack } = useOwnPieces.getState()
  if (notBack) {
    tell('taken', { id: of, name: notBack.names.join(', ') })
  }
}

/** "I use this jewel": straight to an empty socket, unless only the person can say which. */
export async function placeJewel(card: CopiedItemCard): Promise<void> {
  const jewel = jewelOf(card)
  const sockets = await socketsNow()
  if (isUnidentified(card.text)) {
    tell('unidentified', jewel)
    return
  }
  const placeNow = (): JewelPlace =>
    placeOfJewel({
      text: card.text,
      isAllRead: card.missed.length === 0 && !card.hasOddLines,
      sockets: sockets.map(jewelSlot),
      textIn: (slot) => textIn(socketOf(slot)!),
      // Of what may repeat, the button says it is one more.
      isOneMore: card.kept === undefined
    })
  const place = placeNow()
  switch (place.is) {
    case 'no-socket':
      return tell('no-socket', jewel)
    case 'already':
      // Another socket would take it out of its own.
      return tell('elsewhere', jewel)
    case 'put':
    case 'renew':
      return put(jewel, socketOf(place.slot)!, null)
    case 'ask':
      return ask(jewel, place, placeNow)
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
      if (choosing && !choosing.asks.among.includes(socket)) {
        return
      }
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
