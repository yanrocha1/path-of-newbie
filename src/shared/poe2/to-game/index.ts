import type { Poe2ItemRarity } from '../build/build-types'
import type { StatId } from '../highlight-targets'

export const POE2_TO_GAME_CHANNELS = {
  look: 'poe2-to-game:look',
  save: 'poe2-to-game:save',
  choices: 'poe2-to-game:choices',
  choose: 'poe2-to-game:choose'
} as const

/** What the engine measured when the person accepted a swap that brought this. */
export type ToGameGain = { readonly stat: StatId; readonly before: number; readonly after: number }

/** The one reason the app really knows; null when it knows none. */
export type ToGameWhy =
  | { readonly from: 'swap'; readonly gains: readonly ToGameGain[] }
  /** Written by whoever made the build, in the file it came from. */
  | { readonly from: 'author'; readonly text: string }
  | null

const WAYS = ['game', 'folder', 'same', 'replace', 'beside', 'follow'] as const

type Stay = {
  /** Names the entry, for its words to come back to it. */
  readonly key: string
  readonly from: number
  readonly to: number
}

export type ToGamePoint = Stay & {
  readonly node: number
  readonly weaponSet: 0 | 1 | 2
  readonly attribute: 'str' | 'dex' | 'int' | null
  /** Missing when nobody wrote about it. */
  readonly why?: ToGameWhy
}

export type ToGameGem = Stay & {
  /** The game's English name. */
  readonly name: string
  /** Null when it changes along the build, or when nothing says it. */
  readonly level: number | null
  readonly quality: number | null
  readonly why: ToGameWhy
}

export type ToGameSkill = ToGameGem & { readonly supports: readonly ToGameGem[] }

export type ToGameItem = Stay & {
  /** The place's name in the build, such as "Ring 1". */
  readonly place: string
  /** Set only for an item the game's lists have: any other goes as words. */
  readonly unique: string | null
  readonly base: string
  readonly rarity: Poe2ItemRarity
  readonly lines: readonly string[]
  readonly why: ToGameWhy
}

export type ToGameStage = {
  readonly from: number
  readonly to: number
  readonly points: number
  readonly gems: number
  readonly items: number
}

/** How much of the build the game's file has no place for. */
export type ToGameLeft = {
  readonly jewels: number
  readonly metaGems: readonly string[]
  /** Supports of a skill that does not go. */
  readonly supports: readonly string[]
  readonly gemsOff: number
  readonly gemsUnknown: number
  /** Points the game's present tree does not have, or of another ascendancy. */
  readonly points: number
  readonly runes: number
  readonly items: number
  /** Titles of the stages whose level nothing tells, or is the one of another. */
  readonly stages: readonly string[]
  readonly ascendancy: boolean
}

export type ToGameLook = {
  /** Changes with anything the file would tell of the build. */
  readonly id: string
  readonly name: string
  readonly stages: readonly ToGameStage[]
  /** The build does not say when each point is taken: the levels are the app's guess. */
  readonly isGuessed: boolean
  readonly points: readonly ToGamePoint[]
  /** By the point's English name: the swaps name points, not numbers. */
  readonly pointGains: Readonly<Record<string, readonly ToGameGain[]>>
  /** A level of the stage the swaps changed; null when that one is not in the file. */
  readonly swapsAt: number | null
  readonly skills: readonly ToGameSkill[]
  readonly items: readonly ToGameItem[]
  readonly left: ToGameLeft
  /** The file the app wrote before for this build. Its folder stays with the main process. */
  readonly written: ToGameWritten | null
  /** The game's own folder of builds was found: a file goes there with no window to pick one. */
  readonly hasPlace: boolean
  /** The app may offer to take it, once for each build and never after a no. */
  readonly offers: boolean
  /** The person did not turn off that their files go along with the build. */
  readonly mayFollow: boolean
}

export type ToGameWritten = {
  readonly fileName: string
  readonly isOld: boolean
  /** It goes along with the build by itself: the person took it to the game and did not turn it off. */
  readonly follows: boolean
  /** Somebody changed it after the app: it is only replaced when the person says so. */
  readonly isTouched: boolean
}

/** Null without a build, or with one that has nothing the file could tell. */
export type ToGameAnswer = ToGameLook | null

/** Where the words about the whole build go, among those of the entries. */
export const ABOUT_KEY = 'about'

export type ToGameRequest = {
  readonly id: string
  /** The words of each entry, by its key. */
  readonly notes: Readonly<Record<string, string>>
  /** `game` is the game's own folder, `folder` opens the system's picker, `same` is the file written
   *  before, and `replace` and `beside` answer what `save` asked last. `follow` is the only one
   *  nobody pressed: main takes it just for a file the person let go along. */
  readonly to: (typeof WAYS)[number]
}

export type ToGameSaved =
  | { readonly status: 'saved'; readonly fileName: string; readonly isInGame: boolean }
  /** A file of this name is there, and the app did not write it as it is now. */
  | { readonly status: 'asks'; readonly fileName: string }
  | { readonly status: 'cancelled' | 'build-changed' | 'failed' }

export const TO_GAME_CHOICES = [
  'follow',
  'no-follow',
  /** It was on the screen. */
  'offered',
  'no-offer',
  /** This one file stays as somebody left it, and no longer goes along. */
  'leave-file'
] as const
export type ToGameChoice = (typeof TO_GAME_CHOICES)[number]
export type ToGameChoices = { readonly follows: boolean }

export type Poe2ToGameApi = {
  look: () => Promise<ToGameAnswer>
  save: (request: ToGameRequest) => Promise<ToGameSaved>
  choices: () => Promise<ToGameChoices>
  choose: (choice: ToGameChoice) => Promise<ToGameChoices>
}

const MOST_NOTES = 3_000
const LONGEST_NOTE = 1_000

/** A copy with only what a request has, or null. */
export function toGameRequest(value: unknown): ToGameRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const { id, notes, to, ...rest }: Partial<Record<string, unknown>> = { ...value }
  const way = WAYS.find((one) => one === to)
  if (
    typeof id !== 'string' ||
    id.length > 100 ||
    !way ||
    Object.keys(rest).length > 0 ||
    !notes ||
    typeof notes !== 'object' ||
    Array.isArray(notes)
  ) {
    return null
  }
  const written = Object.entries(notes)
  return written.length <= MOST_NOTES &&
    written.every(([, note]) => typeof note === 'string' && note.length <= LONGEST_NOTE)
    ? { id, to: way, notes: Object.fromEntries(written) as Record<string, string> }
    : null
}
