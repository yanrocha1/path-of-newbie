// What a page made by the AI is once read. Everything the AI wrote is here as plain words: the app
// draws them, and nothing of it is ever markup.

export type Span =
  | { readonly kind: 'text' | 'strong'; readonly text: string }
  /** What the AI says is an item or gem. Only the app's own data says whether it is. */
  | { readonly kind: 'name'; readonly text: string }
  | { readonly kind: 'link'; readonly text: string; readonly url: string }
  | { readonly kind: 'spoiler'; readonly spans: readonly Span[] }

export type Words = readonly Span[]

/** A picture the AI asked for, by name. Where it is, and whether there is one, only the app knows. */
export type Picture = {
  /** `name`: an item, gem or unique. `wiki`: a file of the PoE2 Wiki. `painting`: one of ours.
   *  `attached`: one the person handed over in the conversation. */
  readonly from: 'name' | 'wiki' | 'painting' | 'attached'
  readonly name: string
  readonly caption: Words
  readonly spoiler: boolean
  /** The whole line, when it may be words that only look like a request. Shown if the app knows none
   *  by that name; otherwise only the caption stays. */
  readonly instead?: Words
  /** How many paragraphs came before it, for its words to keep their place. */
  readonly at?: number
}

type Pictured = { readonly picture: Picture | null }

export type DocumentTag = { readonly kind: 'bonus' | 'skip'; readonly words: Words }

type Marked = {
  /** The AI did not confirm it. */
  readonly unsure: boolean
  /** The whole of it tells what comes in the story. */
  readonly spoiler: boolean
}

export type Entry = Marked &
  Pictured & {
    readonly title: Words
    readonly note: Words
    readonly tags: readonly DocumentTag[]
    readonly text: readonly Words[]
    readonly where: Words
    readonly gain: Words
    readonly hint: Words
  }

export const LIST_KINDS = [
  'steps',
  'aside',
  'items',
  'cards',
  'flow',
  'care',
  'feature',
  'band',
  'gallery',
  'timeline'
] as const
export type ListKind = (typeof LIST_KINDS)[number]

type PieceHead = Marked & Pictured & { readonly title: Words; readonly lead: readonly Words[] }

export type ListPiece = PieceHead & {
  readonly kind: ListKind
  readonly entries: readonly Entry[]
}

export type ComparePiece = PieceHead & {
  readonly kind: 'compare'
  readonly columns: readonly Words[]
  readonly rows: readonly (Marked & { readonly cells: readonly Words[] })[]
}

export type Piece = ListPiece | ComparePiece

export type DocumentTab = Marked &
  Pictured & {
    readonly id: string
    readonly name: Words
    readonly about: readonly Words[]
    readonly pieces: readonly Piece[]
  }

export const SUBJECTS = [
  'campaign',
  'build',
  'items',
  'crafting',
  'gems',
  'tree',
  'maps',
  'currency',
  'other'
] as const
export type Subject = (typeof SUBJECTS)[number]

export type Source = { readonly name: Words; readonly url: string | null }

export type PageDocument = Pictured & {
  readonly title: Words
  readonly about: Words
  readonly subject: Subject
  /** As the AI wrote it: the app looks for the class by it, and shows no painting when there is none. */
  readonly className: string
  /** Null when the AI did not say it: the page then says so. */
  readonly gameVersion: string | null
  readonly numbers: readonly { readonly value: string; readonly label: string }[]
  readonly unsure: boolean
  /** What looked like a picture under the title, and is words. */
  readonly notes: readonly Words[]
  /** Above the tabs, for all of them. */
  readonly pieces: readonly Piece[]
  readonly tabs: readonly DocumentTab[]
  readonly sources: readonly Source[]
}

/** What was put right or left out, for the AI to know. `line` counts from 1. */
export type Problem = {
  readonly line: number
  readonly what:
    | 'no-title'
    | 'no-version'
    | 'no-source'
    | 'unknown-piece'
    | 'empty-piece'
    | 'bad-link'
    | 'bad-picture'
    | 'many-parts'
    | 'too-much'
    | 'outside'
  readonly about?: string
}

export type ReadDocument = {
  /** Null: there is nothing in it to show. */
  readonly page: PageDocument | null
  readonly problems: readonly Problem[]
}

export const DOCUMENT_LIMITS = {
  text: 120_000,
  line: 1_600,
  title: 120,
  tabs: 12,
  /** More than this in the menu and nobody reads it; they still open. */
  goodTabs: 7,
  pieces: 24,
  entries: 60,
  paragraphs: 12,
  columns: 5,
  numbers: 4,
  sources: 30,
  pictures: 40,
  address: 2_000,
  problems: 40
} as const
