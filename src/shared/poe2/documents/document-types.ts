// What a page made by the AI is once read. Everything the AI wrote is here as plain words: the app
// draws them, and nothing of it is ever markup.

export type Span =
  | { readonly kind: 'text' | 'strong'; readonly text: string }
  /** What the AI says is an item or gem. Only the app's own data says whether it is. */
  | { readonly kind: 'name'; readonly text: string }
  | { readonly kind: 'link'; readonly text: string; readonly url: string }
  | { readonly kind: 'spoiler'; readonly spans: readonly Span[] }

export type Words = readonly Span[]

export type DocumentTag = { readonly kind: 'bonus' | 'skip'; readonly words: Words }

type Marked = {
  /** The AI did not confirm it. */
  readonly unsure: boolean
  /** The whole of it tells what comes in the story. */
  readonly spoiler: boolean
}

export type Entry = Marked & {
  readonly title: Words
  readonly note: Words
  readonly tags: readonly DocumentTag[]
  readonly text: readonly Words[]
  readonly where: Words
  readonly gain: Words
  readonly hint: Words
}

export const LIST_KINDS = ['steps', 'aside', 'items', 'cards', 'flow', 'care'] as const
export type ListKind = (typeof LIST_KINDS)[number]

type PieceHead = Marked & { readonly title: Words; readonly lead: readonly Words[] }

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

export type DocumentTab = Marked & {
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

export type PageDocument = {
  readonly title: Words
  readonly about: Words
  readonly subject: Subject
  /** As the AI wrote it: the app looks for the class by it, and shows no painting when there is none. */
  readonly className: string
  /** Null when the AI did not say it: the page then says so. */
  readonly gameVersion: string | null
  readonly numbers: readonly { readonly value: string; readonly label: string }[]
  readonly unsure: boolean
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
  pieces: 24,
  entries: 60,
  paragraphs: 12,
  columns: 5,
  numbers: 4,
  sources: 30,
  address: 2_000,
  problems: 40
} as const
