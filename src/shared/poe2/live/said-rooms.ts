import type { SetId } from './weapon-sets'

/** The two sets of weapons, by the number the game gives them. */
export type WeaponSet = 1 | 2

/** How many points the game still let the person put in a set, as they read it there, and what changed
 *  in their tree since. The log never says in which set a point went, so `put` and `back` are of any. */
export type SaidRoom = {
  readonly open: number
  readonly put: readonly number[]
  readonly back: readonly number[]
}
export type SaidRooms = Readonly<Partial<Record<WeaponSet, SaidRoom>>>

/** As it is kept: with the points the person had by then. */
export type KeptRoom = {
  readonly at: string
  readonly open: number
  readonly has: readonly number[]
  /** Given back without the app having known of them. */
  readonly gone?: readonly number[]
}
export type KeptRooms = Readonly<Partial<Record<WeaponSet, KeptRoom>>>

/** No set has more places than this in the game. */
export const MOST_ROOM = 24
const MOST_POINTS = 400

export const isWeaponSet = (value: unknown): value is WeaponSet => value === 1 || value === 2
export const isRoom = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MOST_ROOM

const isIds = (value: unknown): value is readonly number[] =>
  Array.isArray(value) && value.length <= MOST_POINTS && value.every((id) => Number.isInteger(id))

function isKeptRoom(raw: unknown): raw is KeptRoom {
  const { at, open, has, gone } = (raw ?? {}) as Record<string, unknown>
  return typeof at === 'string' && isRoom(open) && isIds(has) && (gone === undefined || isIds(gone))
}

/** Only what is whole; undefined with none, as in every file from before 0.9.1. */
export function keptRoomsIn(raw: unknown): KeptRooms | undefined {
  const { 1: one, 2: two } = (raw ?? {}) as Record<number, unknown>
  const rooms = { ...(isKeptRoom(one) && { 1: one }), ...(isKeptRoom(two) && { 2: two }) }
  return Object.keys(rooms).length > 0 ? rooms : undefined
}

export function withRoom(
  rooms: KeptRooms | undefined,
  set: WeaponSet,
  room: KeptRoom | null
): KeptRooms | undefined {
  const { [set]: _, ...others } = rooms ?? {}
  return keptRoomsIn(room ? { ...others, [set]: room } : others)
}

type Now = {
  readonly taken: readonly number[]
  readonly gone?: readonly number[]
  /** Changed before the person said it, though the app hears of it only now. */
  readonly wasThen?: (id: number, room: KeptRoom) => boolean
}

function since(room: KeptRoom, { taken, gone = [], wasThen = () => false }: Now): SaidRoom {
  const [had, has] = [new Set(room.has), new Set(taken)]
  const goneThen = new Set(room.gone)
  const isNews = (id: number): boolean => !wasThen(id, room)
  return {
    open: room.open,
    put: taken.filter((id) => !had.has(id) && isNews(id)),
    back: [
      ...new Set([
        ...room.has.filter((id) => !has.has(id)),
        ...gone.filter((id) => !has.has(id) && !had.has(id) && !goneThen.has(id))
      ])
    ].filter(isNews)
  }
}

/** What was kept, as it is to be read with the points of now. */
export function roomsSince(rooms: KeptRooms | undefined, now: Now): SaidRooms | undefined {
  const { 1: one, 2: two } = rooms ?? {}
  return one || two
    ? { ...(one && { 1: since(one, now) }), ...(two && { 2: since(two, now) }) }
    : undefined
}

/** `isSure`: nothing changed since that could have been of this set. `most`: were all that was given back
 *  since of it, and nothing put. */
export type RoomNow = { readonly open: number; readonly most: number; readonly isSure: boolean }

/** The person's number with what the build supposes of each point since. Null once that makes no sense,
 *  for then it says nothing anymore. */
export function roomNow(
  said: SaidRoom | undefined,
  set: WeaponSet,
  /** Undefined for a point that never goes in a set, as the big stones and the sockets. */
  setOf: (id: number) => SetId | 'both' | undefined
): RoomNow | null {
  if (!said) {
    return null
  }
  const inSet = (ids: readonly number[]): number =>
    ids.filter((id) => setOf(id) === set || setOf(id) === 'both').length
  const open = said.open - inSet(said.put) + inSet(said.back)
  return isRoom(open)
    ? {
        open,
        most: said.open + said.back.filter((id) => setOf(id) !== undefined).length,
        isSure: [...said.put, ...said.back].every((id) => setOf(id) === undefined)
      }
    : null
}
