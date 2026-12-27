import { create } from 'zustand'
import {
  readDocument,
  sayWords,
  type DocumentNews,
  type KeptDocument,
  type ReadDocument
} from '../../../../shared/poe2/documents'
import { openTab, useShellPlace } from '../shell/shell-place'

export type { KeptDocument }

/** Who has them on the disk. The window only says which one goes or stays. */
export type DocumentKeeper = {
  readonly leave: (id: string) => void
  readonly comeBack: (id: string) => void
  readonly undo: (id: string) => void
  readonly erase: (id: string) => void
}

type Place = { readonly tab: string | null; readonly tops: Readonly<Record<string, number>> }

type Documents = {
  readonly documents: readonly KeptDocument[]
  /** The one on the screen; null shows the list. */
  readonly open: string | null
  /** One was finished and the person has not come to see. */
  readonly hasNews: boolean
  /** Excluded a moment ago: out of sight, and still possible to bring back. */
  readonly leaving: readonly string[]
  /** Excluded for good, so that an answer still on its way does not bring it back. */
  readonly gone: ReadonlySet<string>
  /** Where the person was in each one. */
  readonly places: Readonly<Record<string, Place>>
}

const EMPTY: Documents = {
  documents: [],
  open: null,
  hasNews: false,
  leaving: [],
  gone: new Set(),
  places: {}
}
export const useDocuments = create<Documents>(() => EMPTY)
export const UNDO_MS = 10_000
/** By the AI it may happen with this screen out of sight. */
export const UNDO_AI_MS = 60_000

let keeper: DocumentKeeper | null = null
export function keepDocumentsWith(next: DocumentKeeper | null): void {
  keeper = next
}

const reads = new Map<string, { text: string; arriving: boolean; read: ReadDocument }>()
/** Read once for each change of its text. */
export function readKept({ id, text, state }: KeptDocument): ReadDocument {
  const arriving = state === 'making'
  const before = reads.get(id)
  if (before?.text === text && before.arriving === arriving) {
    return before.read
  }
  const read = readDocument(text, arriving)
  reads.set(id, { text, arriving, read })
  return read
}

/** Its title in one line, or null while there is none. */
export function titleOf(document: KeptDocument, spoiler: string | null): string | null {
  const { page } = readKept(document)
  return (page && sayWords(page.title, spoiler)) || null
}

const isSeen = (): boolean => useShellPlace.getState().tab === 'documents'

/** What the AI says of a page. One the person excluded stays excluded, whatever still comes of it:
 *  the answer is false, and nothing is kept. */
export function tellDocument(document: KeptDocument): boolean {
  const { gone, leaving } = useDocuments.getState()
  if (gone.has(document.id)) {
    return false
  }
  // Still possible to bring back: it goes on being written, out of sight.
  const isLeaving = leaving.includes(document.id)
  useDocuments.setState(({ documents, hasNews }) => ({
    documents: [document, ...documents.filter(({ id }) => id !== document.id)],
    hasNews: hasNews || (document.state === 'ready' && !isLeaving && !isSeen())
  }))
  return !isLeaving
}

export const documentsSeen = (): void => {
  if (useDocuments.getState().hasNews) {
    useDocuments.setState({ hasNews: false })
  }
}

export const showDocument = (open: string | null): void => useDocuments.setState({ open })

/** From the card in the conversation. */
export function openDocument(id: string): void {
  showDocument(id)
  openTab('documents')
}

export function rememberPlace(id: string, change: (place: Place) => Place): void {
  useDocuments.setState(({ places }) => ({
    places: { ...places, [id]: change(places[id] ?? { tab: null, tops: {} }) }
  }))
}

let ending: ReturnType<typeof setTimeout> | undefined
let endsAt = 0

/** The time to change one's mind is over: now they really go. */
export function finishRemoving(): void {
  clearTimeout(ending)
  endsAt = 0
  const { leaving } = useDocuments.getState()
  if (leaving.length === 0) {
    return
  }
  useDocuments.setState(({ documents, gone, places }) => ({
    documents: documents.filter(({ id }) => !leaving.includes(id)),
    gone: new Set([...gone, ...leaving]),
    leaving: [],
    places: Object.fromEntries(Object.entries(places).filter(([id]) => !leaving.includes(id)))
  }))
  for (const id of leaving) {
    reads.delete(id)
    keeper?.erase(id)
  }
}

export function removeDocument(id: string, undoMs = UNDO_MS): void {
  clearTimeout(ending)
  // They leave together: a short time does not take from who still had a long one.
  endsAt = Math.max(endsAt, Date.now() + undoMs)
  ending = setTimeout(finishRemoving, endsAt - Date.now())
  keeper?.leave(id)
  useDocuments.setState(({ leaving, open }) => ({
    leaving: [...leaving.filter((one) => one !== id), id],
    open: open === id ? null : open
  }))
}

export function undoRemoving(): void {
  clearTimeout(ending)
  endsAt = 0
  const { leaving } = useDocuments.getState()
  useDocuments.setState({ leaving: [] })
  for (const id of leaving) {
    keeper?.comeBack(id)
  }
}

/** What the AI last did to it goes: a new page is taken out, and one there was goes back. */
export function undoWriting({ id, undo }: KeptDocument): void {
  if (undo?.isNew) {
    removeDocument(id, UNDO_AI_MS)
  } else if (undo) {
    keeper?.undo(id)
  }
}

function hear(news: DocumentNews): void {
  if ('told' in news) {
    tellDocument(news.told)
  } else if (!useDocuments.getState().leaving.includes(news.left)) {
    removeDocument(news.left, UNDO_AI_MS)
  }
}

/** For as long as the app is open. */
export function watchDocuments(): () => void {
  const api = window.api.poe2Documents
  const quiet = (work: Promise<void>): void =>
    void work.catch((error: unknown) => console.error('[poe2] a document stayed as it was', error))
  keepDocumentsWith({
    leave: (id) => quiet(api.leave(id)),
    comeBack: (id) => quiet(api.comeBack(id)),
    undo: (id) => quiet(api.undo(id)),
    erase: (id) => quiet(api.erase(id))
  })
  const stopHearing = api.onChanged(hear)
  quiet(api.get().then((documents) => useDocuments.setState({ documents })))
  const stopClosing = watchClosing()
  return () => {
    stopHearing()
    stopClosing()
    keepDocumentsWith(null)
  }
}

/** The app is closing: what was excluded does not wait for the clock. */
function watchClosing(): () => void {
  window.addEventListener('pagehide', finishRemoving)
  return () => window.removeEventListener('pagehide', finishRemoving)
}

/** The ones to show, the newest first. */
export const shownDocuments = ({ documents, leaving }: Documents): readonly KeptDocument[] =>
  documents
    .filter(({ id }) => !leaving.includes(id))
    .toSorted((one, other) => other.madeAt.localeCompare(one.madeAt))

export const forgetDocuments = (): void => {
  clearTimeout(ending)
  endsAt = 0
  reads.clear()
  useDocuments.setState(EMPTY)
}
