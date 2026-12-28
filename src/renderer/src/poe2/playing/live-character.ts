import { create } from 'zustand'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import {
  roomsSince,
  withRoom,
  type KeptRooms,
  type WeaponSet
} from '../../../../shared/poe2/live/said-rooms'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live/live-character'
import { momentOf, useKeptBuilds } from '../build/kept-builds'

type Marked = {
  readonly level: number | null
  readonly taken: readonly number[] | null
  /** Taken back, the last one first, only while the app is open: the next to take again. */
  readonly dropped?: readonly number[]
}
type ByHand = Marked & {
  readonly past: readonly Marked[]
  /** What they read in the game of each set of weapons: no click takes it back. */
  readonly rooms?: KeptRooms
}

/** Where earlier versions kept the marks, by class and ascendancy. */
const OLD_KEY = 'poe2.playing.v1'
const MOST_UNDOS = 30
const NOTHING: ByHand = { level: null, taken: null, past: [] }

/** `game`: what the game tells, once something listens to it. `byHand`: what the person marked, by the
 *  moment each kept build came. The list of builds keeps it. */
export const useLive = create<{
  game: Poe2LiveCharacter | null
  byHand: Readonly<Record<string, ByHand>>
}>(() => ({ game: null, byHand: {} }))

/** The way in for whoever reads the game: each new state replaces the one before. */
export function tellLiveCharacter(game: Poe2LiveCharacter | null): void {
  useLive.setState({ game })
}

/** Whether the build on the screens is the one of the character in the game: what is said of how they
 *  play is of that character alone. */
export const useIsInGame = (): boolean =>
  useLive(({ game }) => game !== null && game.elsewhere !== true)

/** The game's word first, then the person's, then the file's. */
export function liveCharacter(
  { game, byHand }: { game: Poe2LiveCharacter | null; byHand: ByHand | undefined },
  /** Null when the file does not say it. */
  fileLevel: number | null
): Poe2LiveCharacter {
  const level = game?.level ?? byHand?.level ?? null
  const taken = game?.taken ?? byHand?.taken ?? null
  const rooms = game ? game.rooms : taken ? roomsSince(byHand?.rooms, { taken }) : undefined
  return {
    level: level ?? fileLevel,
    taken,
    source:
      game && (game.level !== null || game.taken !== null)
        ? // Its first points may be supposed from the build; the character is still the game's.
          'game-log'
        : level === null && taken === null
          ? 'build-file'
          : 'by-hand',
    at: game?.at ?? null,
    ...(game?.said !== undefined && { said: game.said }),
    ...(rooms && { rooms }),
    ...(game?.setPlaces !== undefined && { setPlaces: game.setPlaces }),
    ...(game?.setsFull && { setsFull: game.setsFull }),
    ...(game?.enteredAt && { enteredAt: game.enteredAt })
  }
}

function show(owner: string, next: ByHand): void {
  const { byHand } = useLive.getState()
  const { [owner]: _before, ...others } = byHand
  const empty = next.level === null && next.taken === null
  const all = empty && next.past.length === 0 ? others : { ...others, [owner]: next }
  useLive.setState({ byHand: all })
}

function keep(owner: string, next: ByHand): void {
  const before = useLive.getState().byHand[owner]?.taken ?? null
  show(owner, next)
  if (next.taken !== before) {
    void save(owner, next.taken)
  }
}

/** False when it is not on the disk. */
async function save(owner: string, taken: Marked['taken']): Promise<boolean> {
  try {
    await window.api.poe2Build.keepMarked(owner, taken)
    return true
  } catch (error) {
    // It stays on the screen; only the next opening forgets it.
    console.error('[poe2] what was marked was not saved', error)
    return false
  }
}

/** An earlier version kept one progress for all the builds of a class and ascendancy: it goes to the
 *  one used last, and only to it. It is let go once the list has it on the disk. */
async function takeOldMarks(kept: readonly Poe2KeptBuild[]): Promise<void> {
  try {
    const old: unknown = JSON.parse(localStorage.getItem(OLD_KEY) ?? 'null')
    if (kept.length === 0 || !old) {
      return
    }
    const saving: (boolean | Promise<boolean>)[] = []
    for (const [name, raw] of Object.entries(old)) {
      const { taken } = (raw ?? {}) as Record<string, unknown>
      const of = kept.find(
        ({ className, ascendancy }) =>
          [className, ascendancy ?? 'None'].join(' ').toLowerCase() === name
      )
      if (of && !of.marked && Array.isArray(taken) && taken.every(Number.isInteger)) {
        const owner = momentOf(of)
        // Brought already in this opening: on its way to the disk, or it could not be written.
        const isShown = Object.hasOwn(useLive.getState().byHand, owner)
        if (!isShown) {
          show(owner, { level: null, taken, past: [] })
        }
        saving.push(!isShown && save(owner, taken))
      }
    }
    if ((await Promise.all(saving)).every(Boolean)) {
      localStorage.removeItem(OLD_KEY)
    }
  } catch (error) {
    console.error('[poe2] what was marked before was not read', error)
  }
}

/** What the list keeps comes in once: from then on the screen is ahead of it. */
const come = new Set<string>()
function takeKept(kept: readonly Poe2KeptBuild[]): void {
  const { byHand } = useLive.getState()
  const news = kept.flatMap((one) => {
    const owner = momentOf(one)
    const isNew = !come.has(owner)
    come.add(owner)
    return isNew && one.marked && !byHand[owner]
      ? [
          [
            owner,
            { level: null, taken: one.marked, past: [], ...(one.rooms && { rooms: one.rooms }) }
          ] as const
        ]
      : []
  })
  if (news.length > 0) {
    useLive.setState({ byHand: { ...byHand, ...Object.fromEntries(news) } })
  }
  void takeOldMarks(kept)
}
useKeptBuilds.subscribe(({ kept }) => takeKept(kept))

export function markByHand(owner: string, change: Partial<Marked>): void {
  const now = useLive.getState().byHand[owner] ?? NOTHING
  const { past, rooms, ...before } = now
  keep(owner, {
    ...before,
    ...change,
    ...(rooms && { rooms }),
    past: [...past, before].slice(-MOST_UNDOS)
  })
}

/** The person had what they told the app erased. False when some of it stays on the disk. */
export async function forgetByHand(): Promise<boolean> {
  localStorage.removeItem(OLD_KEY)
  const all = Object.entries(useLive.getState().byHand)
  const marked = all.filter(([, { taken }]) => taken !== null)
  const read = all.filter(([, { rooms }]) => rooms)
  useLive.setState({ byHand: {} })
  const saving = [
    ...marked.map(([owner]) => save(owner, null)),
    ...read.map(([owner]) => saveRooms(owner, null))
  ]
  return (await Promise.all(saving)).every(Boolean)
}

export function undoByHand(owner: string): void {
  const { past = [], rooms } = useLive.getState().byHand[owner] ?? {}
  const before = past.at(-1)
  if (before) {
    keep(owner, { ...before, ...(rooms && { rooms }), past: past.slice(0, -1) })
  }
}

/** How many points the game still lets them put in a set, or null to go by the app's count again. */
export function sayRoomByHand(owner: string, set: WeaponSet, open: number | null): void {
  const { rooms: before, ...now } = useLive.getState().byHand[owner] ?? NOTHING
  const has = now.taken ?? []
  const at = new Date().toISOString()
  keepRooms(owner, now, withRoom(before, set, open === null ? null : { at, open, has }))
}

export function forgetRoomsByHand(owner: string): void {
  const { rooms, ...now } = useLive.getState().byHand[owner] ?? NOTHING
  if (rooms) {
    keepRooms(owner, now, undefined)
  }
}

function keepRooms(owner: string, now: ByHand, rooms: KeptRooms | undefined): void {
  show(owner, { ...now, ...(rooms && { rooms }) })
  void saveRooms(owner, rooms ?? null)
}

async function saveRooms(owner: string, rooms: KeptRooms | null): Promise<boolean> {
  try {
    await window.api.poe2Build.keepRooms(owner, rooms)
    return true
  } catch (error) {
    console.error('[poe2] what was read of a set was not saved', error)
    return false
  }
}
