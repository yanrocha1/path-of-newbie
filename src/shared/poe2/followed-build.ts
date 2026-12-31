export const POE2_FOLLOW_CHANNELS = {
  get: 'poe2-follow:get',
  setOn: 'poe2-follow:set-on',
  readNow: 'poe2-follow:read-now',
  take: 'poe2-follow:take',
  keep: 'poe2-follow:keep',
  changed: 'poe2-follow:changed'
} as const

/** What the window may ask; `changed` only goes the other way. */
export const POE2_FOLLOW_REQUESTS: readonly string[] = [
  POE2_FOLLOW_CHANNELS.get,
  POE2_FOLLOW_CHANNELS.setOn,
  POE2_FOLLOW_CHANNELS.readNow,
  POE2_FOLLOW_CHANNELS.take,
  POE2_FOLLOW_CHANNELS.keep
]

/** Why the file on the disk is not on the screen. The build that was there stays. */
export type FollowTrouble = 'gone' | 'unreadable' | 'damaged'

/** An accepted swap the new file does not have, by the names its card showed. */
export type MissingSwap = {
  readonly id: string
  readonly out: readonly string[]
  readonly in: readonly string[]
}

/** Why only the person can choose. `swaps`: the file lacks swaps accepted here. `undone`: they kept
 *  the build here because of a swap, and then undid it. `unknown`: the build here is not what came
 *  from the file, and the list of its swaps is lost. */
export type FollowAsk = 'swaps' | 'undone' | 'unknown'

/** The file was saved with another build. Without `ask` the window takes it as soon as no answer is
 *  being written. `isBack`: with it comes a swap that was undone here. `isOther`: it is not this build
 *  after a change, so it comes beside the one here, which stays whole; with
 *  `ask`, it only seems so. */
export type FollowNews = {
  readonly id: string
  readonly ask: FollowAsk | null
  readonly missing: readonly MissingSwap[]
  readonly isBack: boolean
  readonly isOther: boolean
}

/** Why the build of a file is not followed. `place`: behind a link, or on another PC. `dropped`: the
 *  window gave only what was in it. `planner`: a file of the game's own planner. */
export type NotFollowed = 'place' | 'dropped' | 'planner'

export type FollowState = {
  readonly on: boolean
  /** Only its name: where it is stays with the main process. Null when no file is followed. */
  readonly file: string | null
  readonly notFollowed: NotFollowed | null
  /** The last reading that is in the build here. */
  readonly readAt: string | null
  /** The person kept the build here, and the file still has the other one. */
  readonly differs: boolean
  readonly trouble: FollowTrouble | null
  readonly news: FollowNews | null
}

/** `done`: it is the build now. `stale`: something changed since, and the news did too. `no-room`: the
 *  list of builds is full, and the one here stays. */
export type FollowTaken = 'done' | 'stale' | 'not-saved' | 'no-room'

export type Poe2FollowApi = {
  get: () => Promise<FollowState>
  setOn: (on: boolean) => Promise<FollowState>
  /** Reads the file at once, also with the following turned off. */
  readNow: () => Promise<FollowState>
  take: (id: string) => Promise<FollowTaken>
  /** The build on the screen stays until the file is saved again. */
  keep: (id: string) => Promise<void>
  onChanged: (callback: (state: FollowState) => void) => () => void
}
