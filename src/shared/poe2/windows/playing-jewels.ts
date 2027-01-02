import { JEWEL_ASKS, type JewelAsk } from '../live/jewel-place'
import { isJewelSlot, OWN_SLOTS, type OwnPlace } from '../live/own-pieces'
import { fields, listOf, oneOf, orNull, wholeOrNull, words, wordsOrNull } from './fields'
import { readTipView, type TipView } from './tip-view'

const NAME = 80
const MOST_SOCKETS = 60
const HIGHEST_ID = 999_999
const readPoint = (raw: unknown): number | null => wholeOrNull(raw, HIGHEST_ID)

export type PlayingJewel = {
  readonly socket: number
  /** As the person reads it. */
  readonly name: string
  /** The name of the unique and the base, which its drawing goes by. */
  readonly drawn: readonly string[]
  readonly tip: TipView | null
}

export const SOCKET_NEWS = [
  'placed',
  'out',
  'unidentified',
  'elsewhere',
  'who',
  'no-socket',
  /** What its Undo would put back has another piece in its place. */
  'taken',
  'failed'
] as const
export type SocketNews = (typeof SOCKET_NEWS)[number]

/** The sockets the person has taken and their own jewels in them. */
export type PlayingJewels = {
  readonly sockets: readonly number[]
  readonly mine: readonly PlayingJewel[]
  /** The socket the person opened. */
  readonly open?: {
    readonly socket: number
    /** The next jewel they copy goes there. */
    readonly waits: boolean
    /** The name of one copied a moment ago. */
    readonly recent?: string
  }
  /** Copying an item in the game is still off. */
  readonly off?: true
  /** The jewel they said they use, while they choose where. */
  readonly choosing?: string
  /** Why the app does not choose it by itself, and the only sockets that answer it. */
  readonly asks?: { readonly why: JewelAsk; readonly among: readonly number[] }
  readonly news?: { readonly is: SocketNews; readonly name: string }
}

export const readPlace = (raw: unknown): OwnPlace | null =>
  isJewelSlot(raw) ? raw : oneOf(OWN_SLOTS, raw)

export function readJewels(raw: unknown): PlayingJewels {
  const from = fields(raw, 'jewels')
  const open = orNull(from.open, (one) => {
    const { socket, waits, recent } = fields(one, 'socket')
    const id = readPoint(socket)
    const name = wordsOrNull(recent, NAME)
    return id === null ? null : { socket: id, waits: waits === true, ...(name && { recent: name }) }
  })
  const news = orNull(from.news, (one) => {
    const { is, name } = fields(one, 'news')
    const known = oneOf(SOCKET_NEWS, is)
    return known && { is: known, name: wordsOrNull(name, NAME) ?? '' }
  })
  const choosing = wordsOrNull(from.choosing, NAME)
  const asks = orNull(from.asks, (one) => {
    const { why, among } = fields(one, 'asks')
    const known = oneOf(JEWEL_ASKS, why)
    return known && { why: known, among: listOf(among, MOST_SOCKETS, readPoint) }
  })
  return {
    sockets: listOf(from.sockets, MOST_SOCKETS, readPoint),
    mine: listOf(from.mine, MOST_SOCKETS, (one) => {
      const jewel = fields(one, 'jewel')
      const socket = readPoint(jewel.socket)
      return socket === null
        ? null
        : {
            socket,
            name: words(jewel.name, NAME),
            drawn: listOf(jewel.drawn, 2, (name) => wordsOrNull(name, NAME)),
            tip: readTipView(jewel.tip)
          }
    }),
    ...(open && { open }),
    ...(from.off === true && { off: true }),
    ...(choosing && { choosing }),
    ...(asks && { asks }),
    ...(news && { news })
  }
}
