import type { VersionNotes } from './version-file'

export const POE2_VERSION_CHANNELS = {
  get: 'poe2Version:get',
  setOn: 'poe2Version:setOn',
  askNow: 'poe2Version:askNow',
  download: 'poe2Version:download',
  checkFile: 'poe2Version:checkFile',
  dismiss: 'poe2Version:dismiss',
  step: 'poe2Version:step',
  /** Only from main to the window. */
  changed: 'poe2Version:changed'
} as const

/** What the window may ask; `changed` only goes the other way. */
export const POE2_VERSION_REQUESTS: readonly string[] = [
  POE2_VERSION_CHANNELS.get,
  POE2_VERSION_CHANNELS.setOn,
  POE2_VERSION_CHANNELS.askNow,
  POE2_VERSION_CHANNELS.download,
  POE2_VERSION_CHANNELS.checkFile,
  POE2_VERSION_CHANNELS.dismiss,
  POE2_VERSION_CHANNELS.step
]

/** Why the update stopped. `internet`: it did not come whole. `place`: the address led out of GitHub.
 *  `wrong`: it is not the published file, and it was deleted. `disk`: it could not be written.
 *  `notOpened`: Windows did not open the installer. */
export type UpdateProblem = 'internet' | 'place' | 'wrong' | 'disk' | 'notOpened'

/** All the person can ask of the update: download the version of the notice, stop that, or close the app
 *  and open the installer that came. */
export const UPDATE_PRESSES = ['get', 'cancel', 'install'] as const
export type UpdatePress = (typeof UPDATE_PRESSES)[number]

/** Where the update done by the app is. Each step on needs a press of the person. */
export type UpdateStep =
  | { readonly kind: 'idle' }
  /** `isStalled`: nothing has come for a while. It may still go on by itself, or begin again at a press. */
  | { readonly kind: 'downloading'; readonly percent: number; readonly isStalled?: true }
  /** The file is there and is the published one. It waits while the game is open. */
  | { readonly kind: 'ready'; readonly isPlaying: boolean }
  /** The file is looked at once more, and the app closes. */
  | { readonly kind: 'installing' }
  | { readonly kind: 'failed'; readonly why: UpdateProblem }

export type VersionState = {
  /** The app looks for a new version by itself. */
  readonly on: boolean
  /** A version later than this one. The address of its file stays with the main process. */
  readonly offer: {
    readonly version: string
    readonly notes: VersionNotes
    /** In bytes. Null when the public file does not say it. */
    readonly size: number | null
    /** The downloaded file can be compared with the published one. */
    readonly canCheck: boolean
    /** The app itself can download it; otherwise only the browser does. */
    readonly canGet: boolean
  } | null
  /** The notice is due: once for each version, and not while the game is open. */
  readonly notice: boolean
  /** The download page of this version was opened. */
  readonly opened: boolean
  readonly update: UpdateStep
}

export type VersionAnswer = 'new' | 'same' | 'failed'
export type FileAnswer = 'right' | 'wrong' | 'unreadable' | 'cancelled'

export type Poe2VersionApi = {
  get: () => Promise<VersionState>
  setOn: (on: boolean) => Promise<VersionState>
  askNow: () => Promise<VersionAnswer>
  /** Opens the download page in the person's browser. False when it did not open. */
  download: () => Promise<boolean>
  /** The person picks the file they downloaded; it is only read, never opened nor run. */
  checkFile: () => Promise<FileAnswer>
  dismiss: () => Promise<void>
  /** How it goes comes by `onChanged`. */
  step: (press: UpdatePress) => Promise<void>
  onChanged: (callback: (state: VersionState) => void) => () => void
}
