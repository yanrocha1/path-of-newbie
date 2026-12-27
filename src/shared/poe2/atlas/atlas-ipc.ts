import type { AtlasTool } from '../atlas-tools/tool-names'
import type { AtlasPackage } from './atlas-types'

export const POE2_ATLAS_CHANNELS = {
  getData: 'poe2-atlas:get-data',
  readPoints: 'poe2-atlas:read-points',
  keepPoints: 'poe2-atlas:keep-points',
  answered: 'poe2-atlas:answered',
  /** Main to window: a tool the AI called. */
  asked: 'poe2-atlas:asked'
} as const

/** The same Atlas in each language of the game. A file of the person's own has only one. */
export type AtlasByLanguage = { readonly en: AtlasPackage; readonly pt: AtlasPackage }

/** A call of the AI, for the window to answer. */
export type AtlasAsked = {
  readonly id: string
  readonly tool: AtlasTool
  /** As the AI wrote them, in JSON: only data. */
  readonly args: string
  readonly sessionId: string
  /** The person's last message there; empty when it is long. */
  readonly words: string
  /** It goes in use at once, as the mode of the conversation says. */
  readonly mayUse: boolean
}

export type AtlasAnswer = {
  readonly ok: boolean
  /** The app's own words. */
  readonly head: string
  /** With names and effects of the game, told to the AI as data. */
  readonly data: string
  /** The route is in use already. */
  readonly used: boolean
}

export type Poe2AtlasApi = {
  /** The person's own file when there is a good one, else the Atlas that comes with the app. */
  getData: () => Promise<AtlasByLanguage | null>
  /** Fails while the file is there and does not open. */
  readPoints: () => Promise<AtlasPointsRead>
  /** Done once it is on the disk. `forgetting`: first, the copy of a damaged file loses what the
   *  person answered. */
  keepPoints: (text: string, forgetting: boolean) => Promise<void>
  onAsked: (callback: (asked: AtlasAsked) => void) => () => void
  answered: (id: string, answer: AtlasAnswer) => Promise<void>
}

export type AtlasPointsRead = {
  /** What the person marked, planned and answered, as it was last kept; null when there is none. */
  text: string | null
  /** A file that was damaged is kept beside it, under another name. */
  hasDamaged: boolean
}
