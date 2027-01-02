// A page of the AI as main keeps it and the window gets it, and the mark it leaves in the conversation.

export type KeptDocument = {
  readonly id: string
  /** As the AI wrote it. The page is drawn from it every time. */
  readonly text: string
  /** `failed`: it stopped halfway, with whatever had arrived. */
  readonly state: 'making' | 'ready' | 'failed'
  /** The last time the AI wrote in it. */
  readonly madeAt: string
  /** The person's own pictures in it, as `data:` addresses, by their name in the text. */
  readonly pictures?: Readonly<Record<string, string>>
  /** The last request that wrote in it can still be undone: which writings it had, and whether the page
   *  goes with them. */
  readonly undo?: { readonly stamps: readonly string[]; readonly isNew: boolean }
}

export const POE2_DOCUMENTS_CHANNELS = {
  get: 'poe2-documents:get',
  leave: 'poe2-documents:leave',
  comeBack: 'poe2-documents:come-back',
  undo: 'poe2-documents:undo',
  erase: 'poe2-documents:erase',
  save: 'poe2-documents:save',
  changed: 'poe2-documents:changed'
} as const

export type DocumentNews =
  | { readonly told: KeptDocument }
  /** The AI took it out because the person asked; they can still bring it back. */
  | { readonly left: string }

export type FileToSave = { readonly name: string; readonly html: string }
/** The name the person chose for it, or null when they closed the system's window. */
export type FileSaved = { readonly saved: string | null }

export type Poe2DocumentsApi = {
  get: () => Promise<readonly KeptDocument[]>
  /** Out of sight, and still possible to bring back. */
  leave: (id: string) => Promise<void>
  comeBack: (id: string) => Promise<void>
  /** As it was before the last request that changed it. */
  undo: (id: string) => Promise<void>
  /** For good, also from the copies the app keeps. */
  erase: (id: string) => Promise<void>
  /** Opens the system's window that asks where. */
  save: (file: FileToSave) => Promise<FileSaved>
  onChanged: (callback: (news: DocumentNews) => void) => () => void
}

const ID = /^doc-[0-9a-f]{8}$/
export const isDocumentId = (raw: unknown): raw is string => typeof raw === 'string' && ID.test(raw)

export type DocumentReceipt = {
  /** Each writing has its own. */
  readonly stamp: string
  readonly id: string
  /** As it was then, with the signs that hide a spoiler. */
  readonly title: string
}

const MARK = /\[document\] (doc-[0-9a-f]{8}) ([0-9a-z]{1,16}) ([\w%.~!*'()-]*)/

/** First line of the tool's answer. Without quotes or spaces in the title, it is the same after an
 *  AI's program wraps the answer in JSON. */
export const documentReceipt = ({ id, stamp, title }: DocumentReceipt): string =>
  `[document] ${id} ${stamp} ${encodeURIComponent(title.toWellFormed())}`

export function documentIn(output: string): DocumentReceipt | null {
  const [, id, stamp, written = ''] = MARK.exec(output) ?? []
  if (!id || !stamp) {
    return null
  }
  try {
    return { id, stamp, title: decodeURIComponent(written) }
  } catch {
    // Cut in the middle of a letter: the page itself still has its name.
    return { id, stamp, title: '' }
  }
}
