import {
  AI_NOTE_LETTERS,
  keptFrom,
  noteId,
  notesOf,
  NOTE_KINDS,
  oneLine,
  withMarks,
  withRoom,
  type KeptNotebook,
  type Note,
  type NoteKind
} from '../notebook'
import { comesFrom, speaksOfLine } from './note-rules'
import { compareLines, erasedMark, isErased } from './note-words'

/** What the AI wants of the notebook, after main found it in the person's own words. */
export type NoteWish = {
  readonly action: 'add' | 'correct' | 'erase'
  readonly id: string
  readonly kind: NoteKind | null
  readonly text: string
  /** The person asked for it, in this very message. */
  readonly isAsked: boolean
  /** The person said that something changed, or asked to change it. */
  readonly isChange: boolean
  /** The person's newest message. */
  readonly message: string
}

/** What the window answers. `head` is for the AI alone. */
export type NoteAnswer = { readonly ok: boolean; readonly head: string }

export const NOTE_CHANNELS = {
  asked: 'poe2Notebook:asked',
  answered: 'poe2Notebook:answered'
} as const
export type NoteAsked = { readonly id: string; readonly wish: NoteWish }

export type Poe2NotebookApi = {
  onAsked: (callback: (asked: NoteAsked) => void) => () => void
  answered: (id: string, answer: NoteAnswer) => Promise<void>
}

export const readKind = (value: unknown): NoteKind | null =>
  NOTE_KINDS.find((kind) => kind === value) ?? null

/** Goes with every answer: noting is not something to talk about. */
export const SILENT = ' Go on with your answer and do not mention it.'
const SILENT_UNLESS_ASKED =
  ' Go on with your answer and do not mention it, unless they asked you to remember or to change it.'

const ERASED = 'the player erased this before, and it only comes back when they ask'

type Result = { readonly book: KeptNotebook | null; readonly answer: NoteAnswer }
const no = (head: string): Result => ({
  book: null,
  answer: { ok: false, head: `Not kept: ${head}.${SILENT}` }
})
const done = (book: KeptNotebook | null, head: string): Result => ({
  book,
  answer: { ok: true, head: `${head}.${SILENT_UNLESS_ASKED}` }
})

/** `book` is null when nothing changes. */
export function withAiNote(book: KeptNotebook, wish: NoteWish, now: number): Result {
  const notes = notesOf(book)
  const named = notes.find(({ id }) => id === wish.id)
  const isTheirWish =
    wish.isChange && named !== undefined && speaksOfLine(wish.message, named.text, book.notes ?? [])
  // "Remember that I hate ice" says nothing of the bow.
  const isAsked =
    wish.isAsked &&
    comesFrom(wish.action === 'erase' ? (named?.text ?? '') : wish.text, wish.message)
  if (!book.learns && !isAsked && !(isTheirWish && wish.action !== 'add')) {
    return no('the player turned your own notes off, so note nothing more by yourself')
  }
  if (wish.action !== 'add' && !named) {
    return no('there is no line with that id')
  }
  if (wish.action !== 'add' && named?.by === 'person' && !isTheirWish) {
    return no('the player wrote that line, and only they change it or ask you to')
  }
  if (wish.action === 'erase' && named) {
    return done(erasedFrom(book, notes, named), 'Erased')
  }
  const text = oneLine(wish.text, AI_NOTE_LETTERS)
  if (!text) {
    return no('the line is empty')
  }
  const isBack = !isAsked && isErased(book.erased, text)
  if (named && wish.action === 'correct') {
    if (isBack) {
      return no(ERASED)
    }
    if (named.by === 'ai' && notes.some(({ id, by }) => id === noteId(text) && by === 'person')) {
      // The person's own words are there already: theirs is the one that stays.
      return done(
        { ...book, ...keptFrom(notes.filter((note) => note !== named)) },
        'It was there already'
      )
    }
    return done(replaced(book, notes, named, { text, wish, now }), `Corrected, id ${noteId(text)}`)
  }
  // The same words first: several may be about the same thing.
  const same =
    notes.find((note) => note.id === noteId(text)) ??
    notes.find((note) => compareLines(note.text, text) !== 'other')
  if (same) {
    const isOpposite = compareLines(same.text, text) === 'opposite'
    if (same.by === 'person') {
      return isOpposite
        ? no(
            `the player wrote the opposite in line ${same.id}. It stays until they say it no longer holds`
          )
        : done(replaced(book, notes, same, { text: same.text, wish, now }), 'It was there already')
    }
    return done(replaced(book, notes, same, { text, wish, now }), `Updated, id ${noteId(text)}`)
  }
  if (isBack) {
    return no(ERASED)
  }
  const added = withLines(book, [{ text, kind: wish.kind ?? 'prefer' }], now)
  return added.kept === 0
    ? no('the AI memory is full')
    : done(added.book, `Kept, id ${noteId(text)}`)
}

function replaced(
  book: KeptNotebook,
  notes: readonly Note[],
  old: Note,
  { text, wish, now }: { text: string; wish: NoteWish; now: number }
): KeptNotebook {
  const isSame = text === old.text
  const next: Note = {
    ...old,
    text,
    id: noteId(text),
    kind: (isSame ? null : wish.kind) ?? old.kind,
    at: now,
    times: old.times + (isSame || wish.action === 'add' ? 1 : 0),
    isNew: old.isNew || !isSame
  }
  // Corrected into words another line already has: one is left.
  const others = notes.map((note) => (note === old ? next : note))
  const only = others.filter((note) => note === next || note.id !== next.id)
  return { ...book, ...keptFrom(only) }
}

const erasedFrom = (book: KeptNotebook, notes: readonly Note[], gone: Note): KeptNotebook => ({
  ...book,
  ...keptFrom(notes.filter((note) => note !== gone)),
  erased: withMarks(book.erased, [erasedMark(gone.text)])
})

export function withoutNote(book: KeptNotebook, id: string): KeptNotebook {
  const notes = notesOf(book)
  const gone = notes.find((note) => note.id === id)
  return gone ? erasedFrom(book, notes, gone) : book
}

export function withoutNotes(book: KeptNotebook): KeptNotebook {
  return {
    ...book,
    notes: [],
    noteAbout: {},
    erased: withMarks(book.erased, (book.notes ?? []).map(erasedMark))
  }
}

/** Lines of the AI's that the person let in, one by one or from the summary. */
export function withLines(
  book: KeptNotebook,
  lines: readonly { readonly text: string; readonly kind: NoteKind }[],
  now: number
): { readonly book: KeptNotebook; readonly kept: number } {
  const fresh = lines.map(({ text, kind }): Note => {
    const line = oneLine(text, AI_NOTE_LETTERS)
    return { id: noteId(line), text: line, kind, by: 'ai', at: now, times: 1, isNew: true }
  })
  const had = notesOf(book)
  const { notes } = withRoom([
    ...had,
    ...fresh.filter(({ id }, at) => ![...had, ...fresh.slice(0, at)].some((one) => one.id === id))
  ])
  const kept = notes.filter(({ id }) => fresh.some((note) => note.id === id))
  // Asked for again, they may be told again.
  const erased = book.erased.filter((mark) => !kept.some(({ text }) => isErased([mark], text)))
  return { book: { ...book, ...keptFrom(notes), erased }, kept: kept.length }
}
