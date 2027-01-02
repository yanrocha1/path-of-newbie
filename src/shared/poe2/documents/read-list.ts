import { fieldNamed } from './document-names'
import {
  DOCUMENT_LIMITS as MOST,
  type DocumentTag,
  type Entry,
  type ListPiece,
  type Words
} from './document-types'
import { readUnsure, splitParts } from './document-words'
import {
  isTableRule,
  ITEM,
  readField,
  readPictureItem,
  saysNo,
  type Growing,
  type LineReader,
  type Said
} from './line-reader'

type OpenEntry = Growing<Entry, 'tags' | 'text'>
export type OpenList = Omit<Growing<ListPiece, 'lead'>, 'entries'> & {
  entries: OpenEntry[]
  /** Over the limit: what is said of the one left out must not go to the one before it. */
  isFull: boolean
}

/** Title | short note | bonus | skip: why. What comes after the title goes in any order. */
function readEntry(reader: LineReader, written: string): OpenEntry {
  const { text, unsure } = readUnsure(reader.continued(written))
  const [title = '', ...rest] = splitParts(text)
  const tags: DocumentTag[] = []
  const notes: string[] = []
  for (const part of rest.filter(Boolean)) {
    const said = readField(part)
    const field = said?.field ?? fieldNamed(part)
    if (field === 'bonus' || field === 'skip') {
      tags.push({ kind: field, words: said ? reader.words(said.value, 60) : [] })
    } else {
      notes.push(field === 'level' ? part.replace(/\s*[:：]\s*/, ' ') : part)
    }
  }
  return {
    title: reader.words(title, MOST.title * 2),
    note: reader.words(notes.join(' · '), 160),
    tags: tags.slice(0, 3),
    text: [],
    where: [],
    gain: [],
    hint: [],
    picture: null,
    unsure,
    spoiler: false
  }
}

function tagOf(reader: LineReader, kind: DocumentTag['kind'], value: string): DocumentTag {
  const isYes = /^(?:sim|yes|true)?$/i.test(value)
  return { kind, words: isYes ? [] : reader.words(value, 90) }
}

function readEntryField(reader: LineReader, entry: OpenEntry, said: Said): void {
  if (said.field === 'picture') {
    entry.picture = reader.picture(said, entry.picture, entry.text)
    return
  }
  const { text, unsure } = readUnsure(said.value)
  const value = reader.continued(text)
  entry.unsure ||= unsure
  switch (said.field) {
    case 'bonus':
    case 'skip':
      // "pule: não" is no reason to skip it.
      if (!saysNo(value) && entry.tags.length < 3) {
        entry.tags.push(tagOf(reader, said.field, value))
      }
      break
    case 'where':
    case 'gain':
    case 'hint':
      entry[said.field] = reader.words(value, 600)
      break
    case 'level':
      entry.note = joinNote(entry.note, reader.words(`Nv ${value}`, 40))
      break
    default:
      // Already continued: a second time would show what is hidden.
      if (value !== '' && entry.text.length < MOST.paragraphs) {
        entry.text.push(reader.words(value))
      }
  }
}

const joinNote = (note: Words, more: Words): Words =>
  note.length > 0 ? [...note, { kind: 'text', text: ' · ' }, ...more] : more

export function readListLine(reader: LineReader, piece: OpenList, text: string): void {
  const isRow = text.startsWith('|') && !text.startsWith('||')
  if (isRow && isTableRule(text)) {
    return
  }
  const item = isRow ? text.replace(/^\||\|$/g, '') : ITEM.exec(text)?.[1]
  const asked = item === undefined ? null : readPictureItem(item)
  if (asked && !piece.isFull) {
    const before = piece.entries.at(-1)
    if (before && !before.picture) {
      readEntryField(reader, before, asked)
      return
    }
    // In a gallery the picture is the thing itself.
    if (!before && !piece.picture && piece.kind !== 'gallery') {
      piece.picture = reader.picture(asked, null, piece.lead)
      return
    }
  }
  if (item !== undefined) {
    if (piece.entries.length < MOST.entries) {
      const entry = readEntry(reader, asked ? '' : item)
      piece.entries.push(entry)
      if (asked) {
        readEntryField(reader, entry, asked)
      }
    } else {
      piece.isFull = true
      reader.tell('too-much', 'entries')
    }
    return
  }
  if (piece.isFull) {
    return
  }
  const last = piece.entries.at(-1)
  const said = readField(text)
  if (said?.field === 'spoiler' || said?.field === 'unsure') {
    const marked = last ?? piece
    marked[said.field] = !saysNo(said.value)
  } else if (said?.field === 'picture' && !last) {
    piece.picture = reader.picture(said, piece.picture, piece.lead)
  } else if (said && last) {
    readEntryField(reader, last, said)
  } else {
    const { text: words, unsure } = readUnsure(text)
    const marked = last ?? piece
    marked.unsure ||= unsure
    reader.paragraph(last?.text ?? piece.lead, words)
  }
}
