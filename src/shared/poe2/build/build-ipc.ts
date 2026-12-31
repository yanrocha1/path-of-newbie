import type { HeraldPace } from '../engine/herald-estimate'
import type { KeptRooms } from '../live/said-rooms'
import type { Poe2BuildErrorCode, Poe2BuildErrorPayload } from './build-errors'
import type { BuildOwner } from './build-owner'
import type { PartFacts, PartLevelFrom, PartReach, Poe2BuildPart } from './build-parts'
import type { Poe2Build } from './build-types'
import type { BuildSelection } from './build-view'

export const POE2_BUILD_CHANNELS = {
  getCurrent: 'poe2-build:get-current',
  importCode: 'poe2-build:import-code',
  importLink: 'poe2-build:import-link',
  importFile: 'poe2-build:import-file',
  importDropped: 'poe2-build:import-dropped',
  listFound: 'poe2-build:list-found',
  importFound: 'poe2-build:import-found',
  listBrought: 'poe2-build:list-brought',
  importBrought: 'poe2-build:import-brought',
  keepFiles: 'poe2-build:keep-files',
  keepFound: 'poe2-build:keep-found',
  partsOf: 'poe2-build:parts-of',
  joinParts: 'poe2-build:join-parts',
  listKept: 'poe2-build:list-kept',
  useKept: 'poe2-build:use-kept',
  removeKept: 'poe2-build:remove-kept',
  keepStage: 'poe2-build:keep-stage',
  renameKept: 'poe2-build:rename-kept',
  linkCharacter: 'poe2-build:link-character',
  keepMarked: 'poe2-build:keep-marked',
  keepRooms: 'poe2-build:keep-rooms',
  keepPace: 'poe2-build:keep-pace',
  clear: 'poe2-build:clear',
  changed: 'poe2-build:changed',
  /** Main to window: the kept builds, always before the build that is now on the screen. */
  keptChanged: 'poe2-build:kept-changed',
  /** Main to window: a guide's export button gave a build, or something that is none. */
  brought: 'poe2-build:brought'
} as const

/** What the window may ask. `listFound` gives names of the builds in Path of Building's folder and in
 *  the game's planner's, and `importFound` takes only one of the ids it gave. `importDropped` takes
 *  the name and the text of a file the person dropped: never a place on the disk. `listBrought` and
 *  `importBrought` do the same for the builds that came by the export button of a site. `keepFiles`
 *  and `keepFound` only put files beside those, and `joinParts` makes one build of them, by ids. */
export const POE2_BUILD_REQUESTS: readonly string[] = [
  POE2_BUILD_CHANNELS.getCurrent,
  POE2_BUILD_CHANNELS.importCode,
  POE2_BUILD_CHANNELS.importLink,
  POE2_BUILD_CHANNELS.importFile,
  POE2_BUILD_CHANNELS.importDropped,
  POE2_BUILD_CHANNELS.listFound,
  POE2_BUILD_CHANNELS.importFound,
  POE2_BUILD_CHANNELS.listBrought,
  POE2_BUILD_CHANNELS.importBrought,
  POE2_BUILD_CHANNELS.keepFiles,
  POE2_BUILD_CHANNELS.keepFound,
  POE2_BUILD_CHANNELS.partsOf,
  POE2_BUILD_CHANNELS.joinParts,
  POE2_BUILD_CHANNELS.listKept,
  POE2_BUILD_CHANNELS.useKept,
  POE2_BUILD_CHANNELS.removeKept,
  POE2_BUILD_CHANNELS.keepStage,
  POE2_BUILD_CHANNELS.renameKept,
  POE2_BUILD_CHANNELS.linkCharacter,
  POE2_BUILD_CHANNELS.keepMarked,
  POE2_BUILD_CHANNELS.keepRooms,
  POE2_BUILD_CHANNELS.keepPace,
  POE2_BUILD_CHANNELS.clear
]

/** Every build the person brought stays until they take it out; past this many, they choose which. */
export const MOST_KEPT_BUILDS = 20
export const LONGEST_BUILD_LABEL = 40

/** What a build came by: `from` is the site of the guide, or the name of the file. */
export type BuildOrigin = {
  readonly kind: 'guide' | 'file' | 'code'
  readonly from: string
}

export type Poe2BuildImportResult =
  | { readonly ok: true; readonly build: Poe2Build }
  | { readonly ok: false; readonly error: Poe2BuildErrorPayload }
  | { readonly ok: false; readonly cancelled: true }

/** Why a file did not become a phase. `zip`: only some of what is in it opened. */
export type LeftOutWhy = 'broken' | 'not-build' | 'too-large' | 'again' | 'zip' | 'program' | 'many'
/** A file left out of the phases, which never stops the others. `name` is empty when it is not known. */
export type LeftOut = { readonly name: string; readonly why: LeftOutWhy }
/** Files kept beside each other, not yet a build: ids of `listBrought`, and those left out. */
export type KeptFiles = { readonly ids: readonly string[]; readonly out: readonly LeftOut[] }
/** What the person picked: more than one file waits to be put together. */
export type Poe2FileImportResult =
  | Poe2BuildImportResult
  | { readonly ok: false; readonly files: KeptFiles }

/** A file the person dropped: never a place on the disk. */
export type DroppedFile = {
  readonly name: string
  readonly bytes: Uint8Array
  /** When it was last changed, by the system. */
  readonly made?: number
}

/** One of the files a build is to be made of, by the id `listBrought` or `partsOf` gave. */
export type ChosenPart = {
  readonly id: string
  readonly level: number
  readonly by: PartLevelFrom
  readonly used: boolean
}
export type JoinRequest = {
  /** The kept build they become, which goes on with its character, pieces and conversation. Null for a
   *  new one. */
  readonly into: string | null
  readonly parts: readonly ChosenPart[]
  /** Kept builds that are inside it from now on, and leave the list. */
  readonly drop: readonly string[]
  /** The person said yes to losing the swaps accepted in them. */
  readonly withoutSwaps: boolean
}
export type JoinResult = Poe2BuildImportResult | { readonly ok: false; readonly swaps: number }

/** A phase inside a kept build. */
export type Poe2KeptPart = PartFacts & Omit<Poe2BuildPart, 'id' | 'name' | 'points'>

/** A build kept on this PC by Path of Building or by the game's own planner. Its place stays with the main process. */
export type Poe2FoundBuild = {
  /** Good until the next list. */
  readonly id: string
  readonly origin: 'path-of-building' | 'game-planner'
  readonly name: string
  /** The folders it is in, inside the program's own. */
  readonly folder: string | null
  readonly changedAt: number
  readonly level: number | null
  readonly className: string | null
  readonly ascendancy: string | null
}

/** A build that came by the export button of a site, kept by the app. */
export type Poe2BroughtBuild = PartFacts & {
  readonly at: number
  /** Empty for a file the person dropped or picked. */
  readonly site: string
  readonly gems: number
}

/** One of the person's own builds, each with its own file, swaps, plans, Atlas and conversation. */
export type Poe2KeptBuild = {
  readonly id: string
  /** The one on the screens. */
  readonly current: boolean
  /** The name of its file, or what the build is when it came without one. */
  readonly name: string
  /** The name the person gave it, which comes before that one; empty for none. */
  readonly label: string
  readonly origin: BuildOrigin
  /** The characters of the game the person said are of this build, by the ids the live state gives. */
  readonly characters: readonly string[]
  /** Those they said are not of it. */
  readonly refused: readonly string[]
  /** The points the person marked by hand; null when they marked none. */
  readonly marked: readonly number[] | null
  /** How many points they read in the game that each set of weapons still takes. */
  readonly rooms?: KeptRooms
  /** How they play it, for the estimate of a Herald. */
  readonly herald?: HeraldPace
  readonly className: string
  readonly ascendancy: string | null
  /** Null when the file does not say it. */
  readonly level: number | null
  readonly usedAt: number
  /** When its latest version came. The build itself keeps the moment of the first one. */
  readonly broughtAt: string
  /** How its Atlas and its conversation are found. */
  readonly owner: BuildOwner
  /** The stage the person chose; null for the one the file was saved with. */
  readonly stage: BuildSelection | null
  /** A file of the game's planner, or several. */
  readonly isPlanner: boolean
  /** The page its files came from; empty when it is not known. */
  readonly guide: string
  /** Empty also for one saved before phases were kept. */
  readonly parts: readonly Poe2BuildPart[]
  readonly reach: PartReach | null
}

/** `id` is of `listBrought`. */
export type Poe2BroughtNews = { readonly id: string } | { readonly error: Poe2BuildErrorCode }

export type Poe2BuildApi = {
  getCurrent: () => Promise<Poe2Build | null>
  importCode: (code: string) => Promise<Poe2BuildImportResult>
  importLink: (url: string) => Promise<Poe2BuildImportResult>
  importFile: () => Promise<Poe2FileImportResult>
  importDropped: (fileName: string, text: string) => Promise<Poe2BuildImportResult>
  listFound: () => Promise<readonly Poe2FoundBuild[]>
  importFound: (id: string) => Promise<Poe2BuildImportResult>
  listBrought: () => Promise<readonly Poe2BroughtBuild[]>
  /** `beside`: the person said it is another build, and it takes the place of none. */
  importBrought: (id: string, beside?: boolean) => Promise<Poe2BuildImportResult>
  keepFiles: (files: readonly DroppedFile[]) => Promise<KeptFiles>
  /** `ids` are of `listFound`. */
  keepFound: (ids: readonly string[]) => Promise<KeptFiles>
  /** The phases of a kept build, also of one that came before they were kept. */
  partsOf: (id: string) => Promise<readonly Poe2KeptPart[]>
  joinParts: (request: JoinRequest) => Promise<JoinResult>
  listKept: () => Promise<readonly Poe2KeptBuild[]>
  useKept: (id: string) => Promise<Poe2BuildImportResult>
  removeKept: (id: string) => Promise<void>
  /** Of the build on the screen: `importedAt` says which one the window meant. */
  keepStage: (importedAt: string, stage: BuildSelection | null) => Promise<void>
  /** An empty name goes back to the one of the file. */
  renameKept: (id: string, label: string) => Promise<void>
  /** Of which build a character of the game is; null for none of those there are now. */
  linkCharacter: (character: string, id: string | null) => Promise<void>
  /** The points marked by hand in the build of this moment. */
  keepMarked: (importedAt: string, points: readonly number[] | null) => Promise<void>
  /** What they read of each set of weapons there; null takes it back. */
  keepRooms: (importedAt: string, rooms: KeptRooms | null) => Promise<void>
  /** The cycle and the hits a second of the estimate of a Herald; null goes back to the app's. */
  keepPace: (importedAt: string, pace: HeraldPace | null) => Promise<void>
  /** Takes the build on the screen out of the list. */
  clear: () => Promise<void>
  onChanged: (callback: (build: Poe2Build | null) => void) => () => void
  onKeptChanged: (callback: (kept: readonly Poe2KeptBuild[]) => void) => () => void
  onBrought: (callback: (news: Poe2BroughtNews) => void) => () => void
}
