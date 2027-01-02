import { headKind } from './document-names'
import {
  DOCUMENT_LIMITS as MOST,
  type DocumentTab,
  type Piece,
  type ReadDocument,
  type Source,
  type Words
} from './document-types'
import { readUnsure, safeLink, splitParts, visible } from './document-words'
import {
  ITEM,
  LineReader,
  readField,
  readPictureItem,
  readPictureSign,
  saysNo,
  type Growing
} from './line-reader'
import { readListLine, type OpenList } from './read-list'
import { noOpening, readOpeningLine, type Opening } from './read-opening'
import { closeTable, readTableLine, type OpenTable } from './read-table'

type OpenPiece = OpenList | OpenTable
type OpenTab = Omit<Growing<DocumentTab, 'about'>, 'pieces'> & { pieces: OpenPiece[] }

/** `### [passos] What to do`: the signs before it are the Markdown an AI adds by habit. A link begins
 *  the same way, and `[x]` is a box to mark. */
const HEAD = /^[#*>\s]{0,8}\[\s*([\p{L}][\p{L}\p{M} _-]{1,28})\s*\](?!\s*\()[\s:*]*(.*)$/u
/** Null for the line of a picture written in the same signs. */
export const headOf = (text: string): RegExpExecArray | null =>
  readPictureSign(text) ? null : HEAD.exec(text)
const HALF_HEAD = /^[#*>\s]{0,8}\[[^\]]*$/

const isTable = (piece: OpenPiece): piece is OpenTable => piece.kind === 'compare'
const withoutLinks = (words: Words): Words =>
  words.map((span) => (span.kind === 'link' ? { kind: 'text', text: span.text } : span))

class DocumentReader extends LineReader {
  private place: 'nowhere' | 'page' | 'tab' | 'piece' | 'sources' = 'nowhere'
  private readonly opening: Opening = noOpening()
  private readonly pieces: OpenPiece[] = []
  private readonly tabs: OpenTab[] = []
  private readonly sources: Source[] = []
  private piece: OpenPiece | null = null

  read(written: string, number: number): void {
    this.line = number
    const text = written.trim()
    if (text === '' || /^(?:`{3,}|~{3,}|[-*_]{3,}$)/.test(text)) {
      return
    }
    const head = headOf(text)
    if (head) {
      this.readHead(head[1]!, head[2]!)
    } else if (this.place === 'tab') {
      this.readTab(this.tabs.at(-1)!, text)
    } else if (this.place === 'sources') {
      this.readSource(text)
    } else if (this.place !== 'piece') {
      readOpeningLine(this, this.opening, text, this.place === 'page')
    } else if (this.piece) {
      this.readPiece(this.piece, text)
    }
  }

  private readPiece(piece: OpenPiece, text: string): void {
    if (isTable(piece)) {
      readTableLine(this, piece, text)
    } else {
      readListLine(this, piece, text)
    }
  }

  private readHead(written: string, rest: string): void {
    this.beginPiece()
    this.piece = null
    const known = headKind(written)
    if (known === null) {
      this.tell('unknown-piece', written)
    }
    const { text, unsure } = readUnsure(rest)
    const title = this.words(text, MOST.title)
    // What it holds is still worth reading, as plain cards.
    const kind = known ?? 'cards'
    if (kind === 'page') {
      this.place = 'page'
      this.opening.unsure ||= unsure
      if (title.length > 0) {
        this.opening.title = title
      }
    } else if (kind === 'sources') {
      this.place = 'sources'
    } else if (kind === 'tab') {
      this.beginTab(title, unsure)
    } else {
      this.beginOf(kind, title, unsure)
    }
  }

  private beginTab(name: Words, unsure: boolean): void {
    this.place = 'tab'
    const id = `tab-${this.tabs.length + 1}`
    this.tabs.push({ id, name, about: [], pieces: [], picture: null, unsure, spoiler: false })
    if (this.tabs.length > MOST.tabs) {
      this.tell('too-much', 'tabs')
    }
  }

  private beginOf(kind: Piece['kind'], title: Words, unsure: boolean): OpenPiece {
    this.place = 'piece'
    const into = this.tabs.at(-1)?.pieces ?? this.pieces
    const common = { title, unsure, spoiler: false, lead: [], picture: null }
    const piece: OpenPiece =
      kind === 'compare'
        ? { ...common, kind, columns: [], rows: [] }
        : { ...common, kind, entries: [], isFull: false }
    if (into.length < MOST.pieces) {
      into.push(piece)
    } else {
      this.tell('too-much', 'pieces')
    }
    this.piece = piece
    return piece
  }

  private readTab(tab: OpenTab, text: string): void {
    const item = ITEM.exec(text)?.[1]
    const asked = item === undefined || tab.picture ? null : readPictureItem(item)
    if (item !== undefined && !asked) {
      // The piece was forgotten: a list alone in a tab is what to do in it.
      this.readPiece(this.beginOf('steps', [], false), text)
      return
    }
    const said = asked ?? readField(text)
    if (said?.field === 'spoiler' || said?.field === 'unsure') {
      tab[said.field] = !saysNo(said.value)
    } else if (said?.field === 'picture') {
      tab.picture = this.picture(said, tab.picture, tab.about)
    } else if (said?.field === 'title' && tab.name.length === 0) {
      tab.name = this.words(said.value, MOST.title)
    } else {
      const { text: about, unsure } = readUnsure(said?.field === 'about' ? said.value : text)
      tab.unsure ||= unsure
      this.paragraph(tab.about, about)
    }
  }

  /** "Name | address", or a link anywhere in the line. One without an address is only its name. */
  private readSource(text: string): void {
    const parts = splitParts(ITEM.exec(text)?.[1] ?? text)
    const words = this.words(parts.join(' '))
    const url = words.find((span) => span.kind === 'link')?.url ?? null
    if (url !== null && this.sources.some((one) => one.url === url)) {
      return
    }
    if (this.sources.length >= MOST.sources) {
      this.tell('too-much', 'sources')
      return
    }
    const isApart = parts.length > 1 && safeLink(parts.at(-1)!) !== null
    const name = isApart ? this.words(parts.slice(0, -1).join(' '), MOST.title) : words
    if (name.length > 0) {
      this.sources.push({ name: withoutLinks(name), url })
    }
  }

  private closed(open: readonly OpenPiece[], arriving: boolean): readonly Piece[] {
    return open.flatMap((piece): Piece[] => {
      if (isTable(piece)) {
        const table = closeTable(piece)
        if (table) {
          return [table]
        }
      } else {
        const { isFull: _isFull, ...list } = piece
        const entries = list.entries.filter(
          ({ title, text, where, gain, hint, picture }) =>
            text.length > 0 ||
            picture !== null ||
            [title, where, gain, hint].some((words) => words.length > 0)
        )
        const isTold = list.kind === 'feature' || list.kind === 'band'
        const hasOwn = list.picture !== null || (isTold && list.title.length > 0)
        if (entries.length > 0 || list.lead.length > 0 || hasOwn) {
          return [{ ...list, entries }]
        }
      }
      if (!arriving) {
        this.tell('empty-piece', piece.kind)
      }
      return []
    })
  }

  end(arriving: boolean): ReadDocument {
    const { opening, sources } = this
    const pieces = this.closed(this.pieces, arriving)
    const tabs = this.tabs
      .slice(0, MOST.tabs)
      .map((tab) => ({ ...tab, pieces: this.closed(tab.pieces, arriving) }))
      .filter(
        ({ pieces: own, about, picture }) =>
          arriving || own.length > 0 || about.length > 0 || picture !== null
      )
    this.line = 1
    if (!arriving) {
      if (opening.title.length === 0) {
        this.tell('no-title')
      }
      if (opening.gameVersion === null) {
        this.tell('no-version')
      }
      if (tabs.length > MOST.goodTabs) {
        this.tell('many-parts')
      }
      if (sources.length === 0) {
        this.tell('no-source')
      }
    }
    const hasMore = pieces.length > 0 || tabs.length > 0
    const isShown = hasMore || (arriving && opening.title.length > 0)
    return {
      page: isShown ? { ...opening, pieces, tabs, sources } : null,
      problems: this.problems
    }
  }
}

/** Reads what the AI wrote. It never fails: what is wrong is put right or left out, and told in
 *  `problems`. `arriving`: the rest is still being written, so its last line may be half a line. */
export function readDocument(written: string, arriving = false): ReadDocument {
  const reader = new DocumentReader()
  const isLong = written.length > MOST.text
  const lines = written.slice(0, MOST.text).split(/\r\n?|\n/)
  const last = lines.length - 1
  lines.forEach((line, at) => {
    if (at === last && (arriving || isLong || HALF_HEAD.test(line))) {
      return
    }
    const seen = line.slice(0, MOST.line * 2).replaceAll('\t', ' ')
    reader.read(visible(seen).replace(/<br\s*\/?>/gi, ' '), at + 1)
  })
  if (isLong) {
    reader.tell('too-much', 'text')
  }
  return reader.end(arriving)
}
