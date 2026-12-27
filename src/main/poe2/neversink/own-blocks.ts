import type { BaseList } from '../session-help/base-list'
import { blocksOf, parts, type FilterBlock } from '../session-help/filter-family'

// The blocks somebody put in a NeverSink filter of theirs, taken to a later version of it. NeverSink
// marks every block it writes with `$type` and `$tier`. Only a block without them, under or beside a
// note of the person's own, is surely theirs; and only one whose place in the file is known again in
// the new version goes along, since in a filter the first block that fits wins.

const MARKED = /\$(?:type|tier)->/
/** Of a file where nearly no block has the marks nothing can be told. */
const ENOUGH_MARKED = 0.8

export type LeftBehind = {
  /** How the person will know it: their note, or the first thing it asks for. */
  readonly what: string
  readonly why: 'no-note' | 'no-place' | 'too-wide' | 'unknown-word'
  readonly word?: string
}
export type OwnBlocks = {
  /** Each with the author's block it comes right after; null for the top of the file. */
  readonly sure: readonly {
    readonly lines: readonly string[]
    readonly what: string
    readonly after: string | null
  }[]
  readonly left: readonly LeftBehind[]
}

const headerOf = ({ lines }: FilterBlock): string => lines[0] ?? ''
const isMarked = (block: FilterBlock): boolean => MARKED.test(headerOf(block))
const withoutEnd = (line: string): string => line.replace(/\s+$/, '')
/** What tells one block of the author's from another, in both versions. */
const markOf = (block: FilterBlock): string =>
  (headerOf(block).match(/\$(?:type|tier)->[\w>-]+/g) ?? []).join(' ')

const CODE =
  /^(?:Show|Hide|Minimal|Continue|Class|BaseType|Rarity|\w+Level|Set\w+|Play\w+|Custom\w+|Minimap\w+)\b/
const saidIn = (line: string): string =>
  /#(.*)$/.exec(withoutEnd(line))?.[1]?.replace(/^[#\s=*-]+|[#\s=*-]+$/g, '') ?? ''
const withoutNote = (line: string): string =>
  withoutEnd(line)
    .replace(/#(?=(?:[^"]*"[^"]*")*[^"]*$).*$/, '')
    .trim()

/** A note in words, that the author of the filter did not write: theirs have a number between brackets,
 *  or are in the new version too. */
function noteIn(line: string, authors: ReadonlySet<string>): string | null {
  const said = saidIn(line)
  return /\p{L}{2}/u.test(said) &&
    !/\[\d|\$|^(?:version|type|style|author|buildnotes|name):/i.test(said) &&
    !CODE.test(said) &&
    !authors.has(said)
    ? said.slice(0, 60)
    : null
}

const notesOf = (text: string): ReadonlySet<string> =>
  new Set(text.split('\n').map(saidIn).filter(Boolean))

/** The notes and empty lines at the end of a block are about the one that comes next. */
function split(block: FilterBlock): { own: readonly string[]; next: readonly string[] } {
  const last = block.lines.findLastIndex((line) => !/^\s*(?:#|$)/.test(line))
  return { own: block.lines.slice(0, last + 1), next: block.lines.slice(last + 1) }
}

/** Lines as the file has them, without the odd ends: to tell whether two blocks are the same. */
const bodyOf = (lines: readonly string[]): string =>
  lines
    .map((line) => withoutNote(line).replace(/\s+/g, ' '))
    .filter(Boolean)
    .join('\n')

const KNOWN_COMMANDS = new Set([
  ...'AlwaysShow AreaLevel BaseType Class ItemLevel Quality Rarity Sockets TwiceCorrupted'.split(
    ' '
  ),
  ...'UnidentifiedItemTier Continue MinimapIcon PlayAlertSound PlayEffect SetBackgroundColor'.split(
    ' '
  ),
  ...'SetBorderColor SetFontSize SetTextColor CustomAlertSound StackSize Corrupted Mirrored'.split(
    ' '
  )
])

/** A word the new version, the game's lists and the app do not have: one of them is enough for the game
 *  to refuse the whole file. */
function unknownWord(
  lines: readonly string[],
  known: { readonly commands: ReadonlySet<string>; readonly names: readonly string[] }
): string | null {
  for (const line of lines.slice(1)) {
    const { command, operator, values } = parts(withoutNote(line))
    if (command && !KNOWN_COMMANDS.has(command) && !known.commands.has(command)) {
      return command
    }
    const isName = command === 'BaseType' || command === 'Class'
    const wrong = isName
      ? values.find(
          (value) =>
            !known.names.some((name) =>
              operator === '==' ? name === value : name.toLowerCase().includes(value.toLowerCase())
            )
        )
      : undefined
    if (wrong !== undefined) {
      return wrong
    }
  }
  return null
}

function knownIn(text: string, bases: BaseList) {
  const said = blocksOf(text).flatMap(({ lines }) =>
    lines.slice(1).flatMap((line) => {
      const bare = withoutNote(line)
      return bare ? [parts(bare)] : []
    })
  )
  return {
    commands: new Set(said.map(({ command }) => command)),
    names: [
      ...new Set([
        ...said.flatMap(({ command, values }) =>
          ['BaseType', 'Class'].includes(command) ? values : []
        ),
        ...[...bases.values()].flatMap(({ name, itemClass }) => [name, itemClass])
      ])
    ]
  }
}

/** Those of the person's in `text`. Null when it is not a filter the author's marks are in. */
export function ownBlocksIn(text: string, newer: string, bases: BaseList): OwnBlocks | null {
  const blocks = blocksOf(text)
  const theirs = blocks.slice(1)
  if (theirs.length === 0 || theirs.filter(isMarked).length < theirs.length * ENOUGH_MARKED) {
    return null
  }
  const authors = notesOf(newer)
  const newerBlocks = blocksOf(newer).slice(1)
  const already = new Set(newerBlocks.map((block) => bodyOf(split(block).own)))
  const places = newerBlocks.filter(isMarked).map(markOf)
  const known = knownIn(newer, bases)
  const sure: OwnBlocks['sure'][number][] = []
  const left: LeftBehind[] = []
  let after: string | null = null
  /** The person's note that the blocks of now are under, until one of the author's comes. */
  let note: string | null = null
  let before = split(blocks[0]!).next
  // What comes before the first block is the name of the filter, until the line that touches the block.
  before = before.slice(before.findLastIndex((line) => withoutEnd(line) === '') + 1)
  for (const block of theirs) {
    const { own, next } = split(block)
    if (isMarked(block)) {
      after = markOf(block)
      note = null
    } else {
      const beside = noteIn(headerOf(block), authors)
      const above = before.map((line) => noteIn(line, authors)).findLast(Boolean) ?? null
      const isAuthors = before.some((line) => /\[\d/.test(line))
      note = beside ?? above ?? (isAuthors ? null : note)
      const what = note ?? block.says.at(0) ?? headerOf(block).trim()
      const word = unknownWord(own, known)
      if (already.has(bodyOf(own))) {
        // The author's own, or already there: nothing to take.
      } else if (block.says.length === 0) {
        // It fits everything, so in any other place it would do another thing.
        left.push({ what, why: 'too-wide' })
      } else if (note === null) {
        left.push({ what, why: 'no-note' })
      } else if (after !== null && places.filter((place) => place === after).length !== 1) {
        left.push({ what, why: 'no-place' })
      } else if (word !== null) {
        left.push({ what, why: 'unknown-word', word })
      } else {
        const notes = before.filter((line) => noteIn(line, authors) !== null)
        sure.push({ lines: [...notes, ...own].map(withoutEnd), what, after })
      }
    }
    before = next
  }
  return { sure, left }
}

/** The new version with those blocks in the places they had. */
export function withOwnBlocks(newer: string, { sure }: OwnBlocks): string {
  const [head, ...blocks] = blocksOf(newer)
  const end = head!.lines[0]?.endsWith('\r') ? '\r' : ''
  const at = (place: string | null): string[] =>
    sure
      .filter(({ after }) => after === place)
      .flatMap(({ lines }) => [...lines, ''].map((line) => `${line}${end}`))
  return [
    ...head!.lines,
    ...at(null),
    ...blocks.flatMap((block) => {
      const { own, next } = split(block)
      const mine = isMarked(block) ? at(markOf(block)) : []
      return mine.length > 0 ? [...own, end, ...mine, ...next] : block.lines
    })
  ].join('\n')
}
