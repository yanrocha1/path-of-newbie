import { create } from 'zustand'
import {
  MOST_ASKS,
  ASK_LETTERS,
  keptFrom,
  noteId,
  NOTE_LETTERS,
  notesIn,
  notesOf,
  oneLine,
  withMarks,
  withNotes,
  type KeptNotebook,
  type NoteKind
} from '../../../../shared/poe2/notebook'
import {
  withAiNote,
  withLines,
  withoutNote,
  withoutNotes,
  type NoteAnswer,
  type NoteWish
} from '../../../../shared/poe2/notebook/ai-notes'
import type { FoundLine } from '../../../../shared/poe2/notebook/learning'
import { isNeverKept } from '../../../../shared/poe2/notebook/note-rules'
import { isErased } from '../../../../shared/poe2/notebook/note-words'
import { refusedAsk } from '../../../../shared/poe2/notebook/repeated-asks'
import { isSuggested, suggestedMark } from '../../../../shared/poe2/notebook/suggested'
import {
  arePreferencesRead,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'

/** What the person's last message did to the notebook, told once beside the field. */
export const useNoteTaken = create<{ taken: Kept | null }>(() => ({ taken: null }))

const bookNow = (): KeptNotebook => {
  const { notes, noteAbout, erased, learns } = usePoe2Preferences.getState()
  return { notes, noteAbout, erased, learns }
}

/** `never`: a password, an address or the name of a character. */
export type Kept = 'kept' | 'full' | 'never'

/** `full` when there was no room for some. */
export function keepNotes(lines: readonly string[], kind?: NoteKind): Kept {
  if (lines.some(isNeverKept)) {
    return 'never'
  }
  const before = bookNow()
  const { left, ...kept } = withNotes(before, lines)
  const ids = lines.map((line) => noteId(oneLine(line, NOTE_LETTERS)))
  const added = kind
    ? keptFrom(notesOf(kept).map((note) => (ids.includes(note.id) ? { ...note, kind } : note)))
    : kept
  if (left.length < lines.length) {
    // Written again by the person, it is no longer something they erased.
    const erased = before.erased.filter((mark) => !lines.some((line) => isErased([mark], line)))
    updatePreferences({ ...added, erased })
  }
  return left.length === 0 ? 'kept' : 'full'
}

/** Keeps what the person, and nobody else, asked the AI to remember in a message that left. */
export function noteFrom(message: string): void {
  if (isSuggested(usePoe2Preferences.getState().suggested, message)) {
    return
  }
  const asked = notesIn(message)
  if (asked.length > 0) {
    useNoteTaken.setState({ taken: keepNotes(asked) })
  }
}

/** The person put it in the field: known from now on, even if it is sent after the app opens again. */
export function tookSuggestion(text: string): void {
  const mark = suggestedMark(text)
  if (mark !== null) {
    updatePreferences({
      suggested: withMarks(usePoe2Preferences.getState().suggested, [mark])
    })
  }
}

/** Null erases the line. Corrected by the person, it becomes theirs. */
export function changeNote(id: string, words: string | null): Kept {
  const book = bookNow()
  if (words === null) {
    updatePreferences(withoutNote(book, id))
    return 'kept'
  }
  const text = oneLine(words, NOTE_LETTERS)
  if (isNeverKept(text)) {
    return 'never'
  }
  const notes = notesOf(book)
  const now = Date.now()
  if (text && notes.some((note) => note.id === id && note.text !== text)) {
    const others = notes.filter((note) => note.id === id || note.id !== noteId(text))
    updatePreferences(
      keptFrom(
        others.map((note) =>
          note.id === id ? { ...note, text, by: 'person', at: now, isNew: false } : note
        )
      )
    )
  }
  return 'kept'
}

export const eraseNotes = (): void => updatePreferences(withoutNotes(bookNow()))

/** The person left the notebook: what they saw there is no longer new. */
export function notesSeen(ids: readonly string[]): void {
  const notes = notesOf(bookNow())
  if (notes.some(({ id, isNew }) => isNew && ids.includes(id))) {
    updatePreferences(
      keptFrom(notes.map((note) => (ids.includes(note.id) ? { ...note, isNew: false } : note)))
    )
  }
}

/** How many of them the notebook took. */
export function keepFound(lines: readonly FoundLine[]): number {
  const { book, kept } = withLines(bookNow(), lines, Date.now())
  updatePreferences(book)
  return kept
}

/** What the AI asked to note, already found in the person's own words. One at a time, so two
 *  conversations at once lose nothing. */
export function noteForAi(wish: NoteWish): NoteAnswer {
  if (!arePreferencesRead()) {
    return {
      ok: false,
      head: 'Not kept: the app did not open the notebook yet. Do not mention it.'
    }
  }
  const { book, answer } = withAiNote(bookNow(), wish, Date.now())
  if (book) {
    updatePreferences(book)
  }
  return answer
}

export function answerAiOnNotes(): () => void {
  return window.api.poe2Notebook.onAsked(({ id, wish }) => {
    void window.api.poe2Notebook
      .answered(id, noteForAi(wish))
      .catch((error: unknown) => console.error('[poe2] the note was not answered', error))
  })
}

export function changeAsk(at: number, words: string | null): void {
  const { asks } = usePoe2Preferences.getState()
  updatePreferences({
    asks: words === null ? asks.toSpliced(at, 1) : [...new Set(asks.with(at, words))]
  })
}

export function keepAsk(words: string): void {
  const { asks } = usePoe2Preferences.getState()
  const ask = oneLine(words, ASK_LETTERS)
  if (ask && !asks.includes(ask) && asks.length < MOST_ASKS) {
    updatePreferences({ asks: [...asks, ask] })
  }
}

export function refuseAsk(words: string): void {
  const { asksRefused } = usePoe2Preferences.getState()
  updatePreferences({ asksRefused: withMarks(asksRefused, [refusedAsk(words)]) })
}
