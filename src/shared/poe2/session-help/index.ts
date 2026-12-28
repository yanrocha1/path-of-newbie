import type { OwnSlot } from '../live/own-pieces'
import { NO_CLEANING, type CleaningChange, type FilterCleaning } from './filter-steps'
import { NO_NEVER_SINK, type NeverSinkPress, type NeverSinkState } from './never-sink'

export * from './filter-steps'
export * from './never-sink'

/** The only file the app writes for this, and the name the person looks for in the game. */
export const FILTER_NAME = 'Path of Newbie'
export const FILTER_FILE = `${FILTER_NAME}.filter`

/** `simple` is the app's own; the others are files of the person's, by an id that main gives. */
export const SIMPLE_BASE = 'simple'

export type FilterBase = { readonly id: string; readonly name: string }

export type FilterTrouble =
  /** The game's folder is not on this PC. */
  | 'no-folder'
  /** A file with our name is there and the app did not write it, or the person changed it. */
  | 'taken'
  /** The person's own filter is no longer there, or does not open. */
  | 'base-gone'
  | 'failed'

/** `build`: the build, the stage or the level. `character`: somebody new, who begins with all in sight.
 *  `under`: the filter under the app's, as with a new version of it. */
export const TODO_ABOUT = ['build', 'cleaner', 'looser', 'character', 'under'] as const
export type TodoAbout = (typeof TODO_ABOUT)[number]

export type FilterState = {
  readonly on: boolean
  /** The pieces are being measured, or the file written. */
  readonly isWorking: boolean
  readonly trouble: FilterTrouble | null
  /** What it is on top of: `simple` or one of `bases`. */
  readonly base: string
  /** The filters of the person the app found, only by name. */
  readonly bases: readonly FilterBase[]
  /** What stands out in the file that is there now. Null while there is none. */
  readonly made: {
    readonly level: number | null
    readonly slots: readonly OwnSlot[]
    /** False while it is not known which build is played: then only the one below is in it. */
    readonly knowsBuild: boolean
  } | null
  /** What the person has to do in the game, until they say it is done. */
  readonly todo: 'choose' | 'reload' | null
  /** What changed in it, for what the notice says. */
  readonly todoAbout: TodoAbout
  /** What is wrong by what the game itself says: another filter is in use, or the app's did not load. */
  readonly inGame: 'other' | 'failed' | null
  /** Off because the person turned it off; false for who never had it on. */
  readonly isOffByChoice: boolean
  /** Whether the game's folder is on this PC; null until somebody looked. */
  readonly folder: 'found' | 'missing' | null
  /** The name of the person's own filter that is, or will be, under the app's; null with none. */
  readonly under: string | null
  readonly cleaning: FilterCleaning
  readonly neverSink: NeverSinkState
}

export type VendorReminder = { readonly level: number; readonly slots: readonly OwnSlot[] }

export type SessionHelp = {
  readonly filter: FilterState
  readonly vendors: { readonly on: boolean; readonly reminder: VendorReminder | null }
}

export const NO_SESSION_HELP: SessionHelp = {
  filter: {
    on: false,
    isWorking: false,
    trouble: null,
    base: SIMPLE_BASE,
    bases: [],
    made: null,
    todo: null,
    todoAbout: 'build',
    inGame: null,
    isOffByChoice: false,
    folder: null,
    under: null,
    cleaning: NO_CLEANING,
    neverSink: NO_NEVER_SINK
  },
  vendors: { on: true, reminder: null }
}

export const SESSION_HELP_SEEN = ['filter', 'other-filter', 'vendors'] as const
export type SessionHelpSeen = (typeof SESSION_HELP_SEEN)[number]

export const POE2_SESSION_HELP_CHANNELS = {
  get: 'poe2SessionHelp:get',
  look: 'poe2SessionHelp:look',
  setFilter: 'poe2SessionHelp:setFilter',
  setBase: 'poe2SessionHelp:setBase',
  clean: 'poe2SessionHelp:clean',
  neverSink: 'poe2SessionHelp:neverSink',
  setVendors: 'poe2SessionHelp:setVendors',
  seen: 'poe2SessionHelp:seen',
  changed: 'poe2SessionHelp:changed'
} as const

/** What the app's window may ask; `changed` only goes the other way. */
export const POE2_SESSION_HELP_REQUESTS: readonly string[] = Object.values(
  POE2_SESSION_HELP_CHANNELS
).filter((channel) => channel !== POE2_SESSION_HELP_CHANNELS.changed)

export type Poe2SessionHelpApi = {
  get: () => Promise<SessionHelp>
  /** Looks for the game's folder and the filter in use, without writing anything. */
  look: () => Promise<SessionHelp>
  setFilter: (on: boolean) => Promise<SessionHelp>
  /** One of the ids main gave, or `simple`. */
  setBase: (id: string) => Promise<SessionHelp>
  /** How much the filter hides, and whether the app suggests it. */
  clean: (change: CleaningChange) => Promise<SessionHelp>
  /** The version of NeverSink's filter under the app's: one of the known presses. */
  neverSink: (press: NeverSinkPress) => Promise<SessionHelp>
  setVendors: (on: boolean) => Promise<SessionHelp>
  /** The person did it, or closed the notice. `other-filter`: theirs is another one on purpose. */
  seen: (what: SessionHelpSeen) => Promise<SessionHelp>
  onChanged: (callback: (state: SessionHelp) => void) => () => void
}
