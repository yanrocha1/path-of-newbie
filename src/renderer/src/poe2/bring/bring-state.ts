import { create } from 'zustand'
import type { Poe2BroughtBuild } from '../../../../shared/poe2/build'
import type { TextKey } from '../i18n/use-text'
import type { DraftPart } from './parts-draft'

export type Say = { key: TextKey; params?: Record<string, string | number>; step?: boolean }
export type AppLine = { who: 'app'; says: readonly Say[] }
/** What was said so far. `build` shows the one that is in the app now, `next` what to do with it. */
export type Line =
  | { who: 'me'; text: string }
  | { who: 'me'; say: Say }
  | AppLine
  | { who: 'build' | 'next' }

/** What the talk waits for, and so which answers it offers. */
export type Wait =
  | 'link'
  | 'later'
  | 'guide'
  /** The internet, to open the guide. */
  | 'offline'
  | 'page'
  | 'choose'
  | 'level'
  | 'next'
  /** Putting the phases of a guide together: which guide, whether they are of one, or of the build
   *  there is, their order, one of two for the same level, and losing accepted swaps. */
  | 'group'
  | 'same'
  | 'target'
  | 'order'
  | 'either'
  | 'swaps'

export type Choice = {
  readonly id: string
  /** The site's own words; null when it has none. */
  readonly name: string | null
  /** The link or the code to read it from. */
  readonly source: string
}

/** One build being brought: all that is lost with it. */
export type Talk = {
  open: boolean
  lines: readonly Line[]
  wait: Wait
  /** The page the link was of. */
  page: string | null
  choices: readonly Choice[]
  /** The guide open beside the talk in the first run, where there is no Browser tab yet. */
  guide: string | null
  /** The phases that arrived and are not a build yet. */
  tray: readonly Poe2BroughtBuild[]
  /** Those that may be of the same guide, when the person has to say. */
  groups: readonly (readonly Poe2BroughtBuild[])[]
  draft: readonly DraftPart[]
  /** The list as the person left it, not saved yet, while they bring another phase. `of`: the kept
   *  build it is of; null for a new one. */
  changed: {
    readonly of: string | null
    readonly draft: readonly DraftPart[]
    readonly drop: readonly string[]
  } | null
  /** The kept build the phases go into; null for a new one. */
  into: string | null
  /** Kept builds that are phases of it from now on. */
  drop: readonly string[]
  /** The person already looked for the export button of this guide: it is not asked for again. */
  noButton: boolean
  /** The build whose level was asked and not said yet. */
  levelOf: string | null
  /** What waited when the person went to change the phases of a build: it comes back after. */
  behind: Talk | null
  /** The person left while the answer was still coming: it waits until they see it. */
  unseen: boolean
}

type Bring = Talk & {
  /** What is in the field of the link, here and on the screen without a build; null for the page. */
  written: string | null
  /** The question to the AI, already pressed for, until the conversation takes it. */
  asking: string | null
  /** It goes without what the person is writing or attached, which stays in the field. */
  askedAlone: boolean
}

export const EMPTY: Talk = {
  open: false,
  lines: [],
  wait: 'link',
  page: null,
  guide: null,
  noButton: false,
  choices: [],
  tray: [],
  groups: [],
  draft: [],
  changed: null,
  into: null,
  drop: [],
  levelOf: null,
  behind: null,
  unseen: false
}

export const useBring = create<Bring>(() => ({
  ...EMPTY,
  written: null,
  asking: null,
  askedAlone: false
}))

export const say = (...says: Say[]): AppLine => ({ who: 'app', says })

export function add(line: Line, now: Partial<Bring> = {}): void {
  useBring.setState(({ lines }) => ({ ...now, lines: [...lines, line] }))
}
