import type { Poe2BuildImportResult } from '../build'
import type { BuildPhase } from '../build/phases'
import type { PathChanges } from './path-changes'
import type { PathNumbers } from './path-numbers'

export const POE2_PATH_CHANNELS = {
  list: 'poe2-path:list',
  get: 'poe2-path:get',
  use: 'poe2-path:use',
  keep: 'poe2-path:keep',
  rename: 'poe2-path:rename',
  remove: 'poe2-path:remove',
  compare: 'poe2-path:compare',
  undo: 'poe2-path:undo',
  code: 'poe2-path:code',
  forgetOffers: 'poe2-path:forget-offers',
  /** Main to window: the paths of a build are not the ones it told. */
  changed: 'poe2-path:changed'
} as const

/** The build as the guide has it: it never changes and is never taken out. */
export const ORIGINAL_PATH = 'original'
/** What the person accepted one by one over the original, in the place builds always had. */
export const SWAPS_PATH = 'swaps'
export const LONGEST_PATH_NAME = 40
/** Past this many, the person takes one out before keeping another. */
export const MOST_PATHS = 12

const PATH_ID = /^(?:original|swaps|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/
export const isPathId = (value: unknown): value is string =>
  typeof value === 'string' && PATH_ID.test(value)

/** Of a path or a build the app made, and never of what a build always has. */
export const isOfferedId = (value: unknown): value is string =>
  isPathId(value) && value !== ORIGINAL_PATH && value !== SWAPS_PATH

/** Enough of a stage to say which it is. */
export type PathSince = Pick<BuildPhase, 'key' | 'level' | 'until' | 'final' | 'title'>

export type BuildPath = {
  readonly id: string
  /** `swaps`: made of the swaps the person accepted, so it has no name until they give one. */
  readonly kind: 'original' | 'swaps' | 'path'
  readonly name: string
  /** When it was made; null for the original, which came with the build. */
  readonly at: string | null
  /** The stage it begins at; null when it is of the whole build. */
  readonly since: PathSince | null
  readonly changes: PathChanges
  /** The one every screen follows, when its build is on the screens. */
  readonly current: boolean
}

/** What a conversation offered. */
export type OfferedPath = {
  readonly path: BuildPath
  /** Set for a build that is no path of the one on the screens: of another class, of the person as they
   *  are, or made with none in use. It is kept in My builds, beside the others. */
  readonly apart: {
    readonly className: string
    readonly ascendancy: string | null
    readonly level: number
  } | null
  /** False until the person keeps or uses it. */
  readonly kept: boolean
  /** Null when nobody measured that side. */
  readonly before: PathNumbers | null
  readonly after: PathNumbers | null
  /** It is of the build on the screens. */
  readonly isHere: boolean
  /** The original is another one since it was measured. */
  readonly isOld: boolean
}

export type PathRefusal =
  | 'gone'
  | 'too-many'
  | 'not-saved'
  /** A build kept apart changed after, so taking it back would lose that. */
  | 'changed-since'
export type PathDone = { readonly ok: true } | { readonly ok: false; readonly reason: PathRefusal }

/** `full`: there is no room for one more path of the person's, and nothing changed. */
export type PathUsed = Poe2BuildImportResult | { readonly ok: false; readonly full: true }

/** Two paths of one build, measured in the same way. */
export type PathsCompared = {
  readonly before: PathNumbers | null
  readonly after: PathNumbers | null
}

export type Poe2PathApi = {
  /** Of a kept build, the original first. */
  list: (build: string) => Promise<readonly BuildPath[]>
  /** What the conversation offered by this id; null when it is no longer there. */
  get: (path: string) => Promise<OfferedPath | null>
  /** Puts the build on every screen by this path of it. */
  use: (build: string, path: string) => Promise<PathUsed>
  /** Keeps an offered one without using it. */
  keep: (path: string) => Promise<PathDone>
  /** Takes back a build kept apart, and no other. */
  undo: (path: string) => Promise<PathDone>
  /** Path of Building's code of an offered one; null when it is gone. */
  code: (path: string) => Promise<string | null>
  /** With every conversation gone, so does what they offered and nobody kept. False when some stayed. */
  forgetOffers: () => Promise<boolean>
  rename: (build: string, path: string, name: string) => Promise<PathDone>
  remove: (build: string, path: string) => Promise<PathDone>
  compare: (build: string, before: string, after: string) => Promise<PathsCompared>
  onChanged: (callback: (build: string) => void) => () => void
}
