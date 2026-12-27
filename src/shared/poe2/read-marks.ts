import { withoutAnswerBlocks } from './answer-blocks'
import type { HighlightTarget } from './highlight-targets'

export type ReadAnswer = {
  /** What to draw: only good marks stay, as links; everything else of a mark is gone. */
  text: string
  /** The marked pieces, in order of mention, up to 3. */
  targets: readonly HighlightTarget[]
}

type FindTarget = (written: string) => HighlightTarget | null

const LIMIT = 3
/** Longer words between brackets are never a mark, so they are not held back for one. */
const LONGEST_WORDS = 120

const WORDS = String.raw`!?\\?\[([^\[\]\n]{1,${LONGEST_WORDS}}?)\\?\]`
const MARK = /poe2:/i
const WHOLE_MARK = new RegExp(
  String.raw`${WORDS}[ \t]?\([ \t]*<?poe2:([\w:-]+)>?(?:[ \t]+["'][^"'\n]*["'])?[ \t]*\)`,
  'gi'
)
// A mark cut short, badly closed or written another way still shows its words.
const BROKEN_MARK = new RegExp(
  String.raw`${WORDS}[ \t]?[(\[][ \t]*<?poe2:(?:[^()\[\]\n]{0,120}[>)\]]|[^\s)\]>]*)[>)\]]*`,
  'gi'
)
const LOOSE_TARGET = /[ \t]?[(<[]?(?<![\w/.-])poe2:[\w-][\w:/-]*[)>\]]?/gi

const ARRIVING = [
  // Words that may still become a mark, or the start of the target after them.
  new RegExp(String.raw`!?\\?\[[^\[\]\n]{0,${LONGEST_WORDS}}$`),
  new RegExp(
    String.raw`!?\\?\[[^\[\]\n]{1,${LONGEST_WORDS}}\][ \t]?(?:[(\[][ \t]*<?(?:p|po|poe|poe2|poe2:[^)\]\n]*)?)?$`,
    'i'
  ),
  // A target alone, from its first letter: what was shown is never taken back.
  /[ \t]?[(<[]?(?:(?<![\w/.-])p(?:o(?:e(?:2(?::[\w:/-]*)?)?)?)?)?$/i
]

/** The words alone, for code, copies and wherever a number has no place. */
export function withoutMarks(written: string): string {
  const source = withoutAnswerBlocks(written)
  return MARK.test(source)
    ? source.replace(WHOLE_MARK, '$1').replace(BROKEN_MARK, '$1').replace(LOOSE_TARGET, '')
    : source
}

function withoutArrivingMark(source: string): string {
  // Only the last line can still be arriving.
  const lineStart = source.lastIndexOf('\n') + 1
  const line = source.slice(lineStart)
  const starts = ARRIVING.map((pattern) => line.search(pattern)).filter((start) => start !== -1)
  return starts.length > 0 ? source.slice(0, lineStart + Math.min(...starts)) : source
}

/** Splits at code, whose text is never a mark: odd entries are code. */
function splitCode(source: string): string[] {
  const parts: string[] = []
  let from = 0
  // A fence up to its closing one or the end, or a run of backticks up to the same run.
  const code =
    /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:^[ \t]*(?:>[ \t]*)*\1[`~]*[ \t]*$|$(?![\s\S]))|$)|(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\2(?!`)/gm
  for (const match of source.matchAll(code)) {
    parts.push(source.slice(from, match.index), match[0])
    from = match.index + match[0].length
  }
  parts.push(source.slice(from))
  return parts
}

/** Where the last paragraph starts, outside code: what comes before it can no longer change. */
function lastParagraph(parts: readonly string[]): number {
  let end = parts.reduce((length, part) => length + part.length, 0)
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index] ?? ''
    end -= part.length
    const blank = index % 2 === 0 ? part.search(/\n[ \t]*\n(?![\s\S]*\n[ \t]*\n)/) : -1
    if (blank !== -1) {
      return end + part.indexOf('\n', blank + 1) + 1
    }
  }
  return 0
}

function readPart(source: string, find: FindTarget, before: ReadAnswer): ReadAnswer {
  if (!MARK.test(source)) {
    return { text: before.text + source, targets: before.targets }
  }
  let targets = before.targets
  const readProse = (prose: string): string => {
    // Good marks wait outside the text while the rest is cleaned.
    let text = ''
    let from = 0
    for (const match of prose.matchAll(WHOLE_MARK)) {
      const [whole, words = '', target = ''] = match
      text += withoutMarks(prose.slice(from, match.index))
      from = match.index + whole.length
      const known = find(target)
      if (known && !targets.includes(known) && targets.length < LIMIT) {
        targets = [...targets, known]
      }
      text += known && targets.includes(known) ? `[${words}](poe2:${known})` : words
    }
    return text + withoutMarks(prose.slice(from))
  }
  const text = splitCode(source)
    .map((part, index) => (index % 2 === 1 ? withoutMarks(part) : readProse(part)))
    .join('')
  return { text: before.text + text, targets }
}

const NOTHING: ReadAnswer = { text: '', targets: [] }

/** Reads one answer as it grows. It keeps the paragraphs already read, so each new piece costs
 *  only the last one; any other text is read from the start. It only cuts text and lists pieces. */
export function createMarkReader(
  find: FindTarget
): (source: string, arriving: boolean) => ReadAnswer {
  let read = ''
  let before = NOTHING
  return (source, arriving) => {
    if (!source.startsWith(read)) {
      read = ''
      before = NOTHING
    }
    const rest = source.slice(read.length)
    const settled = arriving ? withoutArrivingMark(rest) : rest
    // Without a mark there is nothing to read again, however long it is.
    const end = arriving && MARK.test(settled) ? lastParagraph(splitCode(settled)) : 0
    if (end > 0) {
      before = readPart(settled.slice(0, end), find, before)
      read = source.slice(0, read.length + end)
    }
    return readPart(settled.slice(end), find, before)
  }
}

/** Reads the marks of a whole answer. */
export function readMarks(
  source: string,
  options: { arriving: boolean; find: FindTarget }
): ReadAnswer {
  return createMarkReader(options.find)(source, options.arriving)
}
