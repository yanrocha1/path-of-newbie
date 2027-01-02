import { DOCUMENT_LIMITS as MOST, type ComparePiece } from './document-types'
import { readUnsure, splitParts } from './document-words'
import {
  isTableRule,
  ITEM,
  readField,
  readPictureItem,
  saysNo,
  type Growing,
  type LineReader
} from './line-reader'

type OpenRow = Growing<ComparePiece['rows'][number], never>
export type OpenTable = Omit<Growing<ComparePiece, 'lead'>, 'rows'> & { rows: OpenRow[] }

const cellsOf = (written: string): readonly string[] =>
  splitParts(written.trim().replace(/^\|(?!\|)|(?<!\|)\|$/g, '')).slice(0, MOST.columns)

export function readTableLine(reader: LineReader, piece: OpenTable, text: string): void {
  const isRow = text.startsWith('|') && !text.startsWith('||')
  if (isRow && isTableRule(text)) {
    // A table of Markdown: what is over this line are the names of the columns.
    const [first] = piece.rows
    if (first && piece.rows.length === 1 && piece.columns.length === 0) {
      piece.columns = first.cells
      piece.rows.length = 0
    }
    return
  }
  const item = ITEM.exec(text)?.[1]
  const inItem = item === undefined ? null : readPictureItem(item)
  const said = inItem ?? readField(text)
  if (said?.field === 'columns') {
    const names = cellsOf(said.value).map((cell) => reader.words(cell, 60))
    // `| A | B`: the first column has no name of its own.
    const isFirstBare = /^\|(?!\|)/.test(said.value) && !/(?<!\|)\|$/.test(said.value)
    piece.columns = (isFirstBare ? [[], ...names] : names).slice(0, MOST.columns)
  } else if (said?.field === 'picture') {
    piece.picture = reader.picture(said, piece.picture, piece.lead)
  } else if (said?.field === 'spoiler' || said?.field === 'unsure') {
    const marked = piece.rows.at(-1) ?? piece
    marked[said.field] = !saysNo(said.value)
  } else if (item !== undefined || isRow || (piece.rows.length > 0 && text.includes('|'))) {
    if (piece.rows.length >= MOST.entries) {
      reader.tell('too-much', 'rows')
      return
    }
    const { text: row, unsure } = readUnsure(reader.continued(item ?? text))
    const cells = cellsOf(row).map((cell) => reader.words(cell, 400))
    piece.rows.push({ unsure, spoiler: false, cells })
  } else {
    const { text: words, unsure } = readUnsure(text)
    piece.unsure ||= unsure
    reader.paragraph(piece.lead, words)
  }
}

/** Every row as wide as the widest, or null without one. */
export function closeTable(piece: OpenTable): ComparePiece | null {
  const rows = piece.rows.filter(({ cells }) => cells.some((cell) => cell.length > 0))
  if (rows.length === 0) {
    return null
  }
  const width = Math.max(piece.columns.length, ...rows.map(({ cells }) => cells.length))
  const filled = (cells: ComparePiece['columns']): ComparePiece['columns'] =>
    Array.from({ length: width }, (_, column) => cells[column] ?? [])
  return {
    ...piece,
    columns: piece.columns.length > 0 ? filled(piece.columns) : [],
    rows: rows.map((row) => ({ ...row, cells: filled(row.cells) }))
  }
}
