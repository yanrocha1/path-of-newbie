import { readLevelDone, type LevelDone } from '../live/level-news'
import { OWN_SLOTS, type OwnSlot } from '../live/own-pieces'
import { isRoom, isWeaponSet, type WeaponSet } from '../live/said-rooms'
import { fields, oneOf, wholeOrNull } from './fields'
import { GEAR_OF, type GearOf } from './playing-gear'
import { MOST_POINTS, readPoint } from './playing'
import { isRoadId } from './playing-road'

export const PLAYING_PLACES = [
  'build',
  'tree',
  'leveling',
  'pieces',
  /** Where the copied jewel waits for its socket. */
  'sockets',
  'match-game',
  'values',
  'copied-setting',
  'follow-game'
] as const
export type PlayingPlace = (typeof PLAYING_PLACES)[number]

const SOCKET_ACTS = [
  'playing-socket',
  'playing-socket-swap',
  'playing-socket-recent',
  'playing-socket-empty'
] as const
export type SocketAct = (typeof SOCKET_ACTS)[number]

/** What can be pressed on the panel. It only touches the person's own progress in this app and what
 *  the app shows: nothing here reaches the game. */
export type PlayingAct =
  /** This point is taken, with those that lead to it; or no longer, with those that hung from it. */
  | { name: 'playing-take' | 'playing-drop'; id: number }
  /** Has this many points: the way is walked, or walked back, up to there. */
  | { name: 'playing-count'; value: number }
  /** The game still lets them put so many points in this set of weapons; null is what the app counts. */
  | { name: 'playing-room'; set: WeaponSet; open: number | null }
  | { name: 'playing-undo' }
  /** The step of the campaign in the title is done, or where it is should show. */
  | { name: 'playing-step-done' | 'playing-step-where'; step: string }
  /** Where to get what will lack. */
  | { name: 'playing-where' }
  /** Back to what the build says of the level. */
  | { name: 'playing-forget' }
  /** The person did what the last levels changed, of what was on the screen. */
  | ({ name: 'playing-level-done' } & LevelDone)
  /** Back to the numbers of the stage the person is in. */
  | { name: 'playing-stage' }
  /** Whose pieces are on the board, and with which set of weapons. */
  | { name: 'playing-gear'; whose: GearOf }
  | { name: 'playing-weapons'; set: WeaponSet }
  /** The campaign is over, or not yet. */
  | { name: 'playing-campaign'; answer: 'done' | 'not-yet' }
  | { name: 'playing-open'; place: PlayingPlace }
  | { name: 'playing-copied'; what: 'ask' | 'search'; id: string }
  /** The person wears the copied item there, or takes that back. */
  | { name: 'playing-wear'; id: string; slot: OwnSlot }
  | { name: 'playing-unwear' }
  /** The person uses the copied jewel: where, they choose on the tree when it is not plain. */
  | { name: 'playing-jewel'; id: string }
  /** A socket of theirs: seen, or the place chosen; another jewel for it; the one just copied; none. */
  | { name: SocketAct; id: number }
  | { name: 'playing-socket-close' }

const LONGEST_ID = 80
const isId = (id: unknown): id is string =>
  typeof id === 'string' && id.length > 0 && id.length <= LONGEST_ID

/** Null when the request is not of the panel; a wrong one of the panel is refused. */
export function readPlayingAct(raw: unknown): PlayingAct | null {
  const from = fields(raw, 'request')
  const plain = oneOf(
    [
      'playing-undo',
      'playing-forget',
      'playing-stage',
      'playing-unwear',
      'playing-where',
      'playing-socket-close'
    ],
    from.name
  )
  if (plain) {
    return { name: plain }
  }
  const onSocket = oneOf(SOCKET_ACTS, from.name)
  if (onSocket) {
    const id = readPoint(from.id)
    return id === null ? refuse() : { name: onSocket, id }
  }
  switch (from.name) {
    case 'playing-take':
    case 'playing-drop': {
      const id = readPoint(from.id)
      return id === null ? refuse() : { name: from.name, id }
    }
    case 'playing-step-done':
    case 'playing-step-where':
      return isRoadId(from.step) ? { name: from.name, step: from.step } : refuse()
    case 'playing-count': {
      const value = wholeOrNull(from.value, MOST_POINTS)
      return value === null || value < 0 ? refuse() : { name: from.name, value }
    }
    case 'playing-room': {
      const { set, open } = from
      return isWeaponSet(set) && (open === null || isRoom(open))
        ? { name: from.name, set, open }
        : refuse()
    }
    case 'playing-level-done': {
      const done = readLevelDone(raw)
      return done === null ? refuse() : { name: from.name, ...done }
    }
    case 'playing-gear': {
      const whose = oneOf(GEAR_OF, from.whose)
      return whose === null ? refuse() : { name: from.name, whose }
    }
    case 'playing-weapons': {
      const { set } = from
      return isWeaponSet(set) ? { name: from.name, set } : refuse()
    }
    case 'playing-campaign': {
      const answer = oneOf(['done', 'not-yet'], from.answer)
      return answer === null ? refuse() : { name: from.name, answer }
    }
    case 'playing-open': {
      const place = oneOf(PLAYING_PLACES, from.place)
      return place === null ? refuse() : { name: from.name, place }
    }
    case 'playing-copied': {
      const what = oneOf(['ask', 'search'], from.what)
      return what === null || !isId(from.id) ? refuse() : { name: from.name, what, id: from.id }
    }
    case 'playing-jewel':
      return isId(from.id) ? { name: from.name, id: from.id } : refuse()
    case 'playing-wear': {
      const slot = oneOf(OWN_SLOTS, from.slot)
      return slot === null || !isId(from.id) ? refuse() : { name: from.name, id: from.id, slot }
    }
    default:
      return null
  }
}

function refuse(): never {
  throw new Error('Blocked by Path of Newbie: unknown request')
}

/** Said by where it happens: the app does these, no window does. */
export const isPlayingAct = (act: { name: string }): act is PlayingAct =>
  act.name.startsWith('playing-')
