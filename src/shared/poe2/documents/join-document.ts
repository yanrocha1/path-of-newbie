import { fold, headKind, type HeadKind } from './document-names'
import { visible } from './document-words'
import { readField } from './line-reader'
import { HEAD } from './read-document'

// A page sent in parts is kept as the text of its parts, so the same reader serves it.

/** One head and what is under it. `key`: what makes it the same part when it comes again. */
type Block = { readonly kind: HeadKind | null; readonly key: string; readonly lines: string[] }
type Parts = {
  readonly page: Block
  /** Those above the tabs. */
  readonly pieces: readonly Block[]
  readonly tabs: readonly Block[]
  readonly sources: Block
}

const block = (kind: HeadKind | null, title = ''): Block => ({
  kind,
  key: `${kind} ${fold(title)}`,
  lines: []
})

function partsOf(text: string): Parts {
  const page = block('page')
  const sources = block('sources')
  const pieces: Block[] = []
  const tabs: Block[] = []
  let into = page
  for (const line of text.split(/\r\n?|\n/)) {
    const head = HEAD.exec(visible(line.slice(0, 400)))
    if (head) {
      const kind = headKind(head[1]!)
      if (kind === 'page') {
        into = page
      } else if (kind === 'sources') {
        into = sources
      } else if (kind === 'tab') {
        into = block(kind, head[2]!)
        tabs.push(into)
      } else if (tabs.length > 0) {
        into = tabs.at(-1)!
      } else {
        into = block(kind, head[2]!)
        pieces.push(into)
      }
    }
    into.lines.push(line)
  }
  return { page, pieces, tabs, sources }
}

const isFilled = ({ lines }: Block): boolean => lines.some((line) => line.trim() !== '')

/** The opening keeps what the new one does not say: a new version alone does not take the title out. */
function joinPage(kept: Block, part: Block): Block {
  if (!isFilled(part) || !isFilled(kept)) {
    return isFilled(part) ? part : kept
  }
  const saidBy = ({ lines }: Block): Map<string, string> => {
    const said = new Map<string, string>()
    for (const line of lines) {
      const head = HEAD.exec(visible(line.slice(0, 400)))
      if (head ? head[2]!.trim() !== '' : line.trim() !== '') {
        const field = head ? 'title' : (readField(line.trim())?.field ?? 'about')
        said.set(field, head ? `titulo: ${head[2]!}` : line)
      }
    }
    return said
  }
  return { ...kept, lines: ['[pagina]', ...new Map([...saidBy(kept), ...saidBy(part)]).values()] }
}

function joinBlocks(kept: readonly Block[], part: readonly Block[]): readonly Block[] {
  const joined = [...kept]
  const places = new Map<string, number[]>()
  for (const [at, { key }] of kept.entries()) {
    const those = places.get(key)
    if (those) {
      those.push(at)
    } else {
      places.set(key, [at])
    }
  }
  for (const one of part) {
    // Two alike in the same part are two: the second never takes the place of the first.
    const at = places.get(one.key)?.shift()
    if (at === undefined) {
      joined.push(one)
    } else {
      joined[at] = one
    }
  }
  return joined
}

/** A page without tabs sent whole again takes the place of the old one; a piece alone, only its own. */
function joinPieces(kept: Parts, part: Parts): readonly Block[] {
  const isSame = part.pieces.some(({ key }) => kept.pieces.some((one) => one.key === key))
  const isWhole =
    isSame &&
    isFilled(part.page) &&
    kept.tabs.length + part.tabs.length === 0 &&
    part.pieces.length >= kept.pieces.length
  return isWhole ? part.pieces : joinBlocks(kept.pieces, part.pieces)
}

function joinSources(kept: Block, part: Block): Block {
  const before = new Set(kept.lines.map((line) => line.trim()))
  const added = part.lines.filter((line) => !before.has(line.trim()) && !HEAD.test(line))
  return isFilled(kept) ? { ...kept, lines: [...kept.lines, ...added] } : part
}

/** Adds one part to a page. A tab, or a piece above the tabs, that is there takes its own place; a new
 *  one goes to the end; the opening and the sources keep what the part does not say again. */
export function joinDocument(keptText: string, partText: string): string {
  const [kept, part] = [partsOf(keptText), partsOf(partText)]
  return [
    joinPage(kept.page, part.page),
    ...joinPieces(kept, part),
    ...joinBlocks(kept.tabs, part.tabs),
    joinSources(kept.sources, part.sources)
  ]
    .filter(isFilled)
    .map(({ lines }) => lines.join('\n').trim())
    .join('\n\n')
}

/** What it has, by the name the AI gave: its tabs, or its pieces when it has none. */
export function partNames(text: string): readonly string[] {
  const { pieces, tabs } = partsOf(text)
  return (tabs.length > 0 ? tabs : pieces).map(({ lines }) => lines[0]!.trim())
}
