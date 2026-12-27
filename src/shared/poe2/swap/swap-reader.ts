import { QuotedText } from './quoted-text'
import { isItem, shownOfLast, startIn, type BlockStart } from './swap-block-start'
import { isJson, objectIn } from './swap-json'
import { writtenSwap } from './written-swap'

type Ours = {
  /** As the answer has them. */
  readonly lines: string[]
  /** The answer's own words before it, in its first line. */
  readonly before: string
  readonly isQuoted: () => boolean
}
export type Found = Ours & { readonly body: string; readonly isCut?: true }
/** `inside` has what comes after the block's name. */
type Fence = {
  readonly mark: string
  readonly ours: Ours | null
  readonly inside: string[]
  readonly isApp: boolean
}

export const withoutEnd = (line: string): string => line.replace(/\r$/, '')
const fenced = (lines: readonly string[]): string => lines.map(withoutEnd).join('\n')

const isMark = (written: string, mark: string): boolean =>
  written.length >= mark.length && written === mark[0]!.repeat(written.length)

/** The marks that end a block, when they come right after its JSON. */
const END = /^\s*(?:\*{1,3}(?=\s|$)|(?:`{3,}|~{3,})[ \t]*(?=\n|$|[^\s`~]))[ \t]*\n?/

/** A block without its end: its JSON goes, whole or cut short, and none of the answer's words.
 *  In an answer that was interrupted, all that comes after its start goes with it. */
function unclosed(ours: Ours, inside: readonly string[], stopped: boolean): (string | Found)[] {
  const rest = fenced(inside).trimStart()
  if (stopped && !isJson(objectIn(rest).json)) {
    return [{ ...ours, body: '', isCut: true }]
  }
  if (!rest.startsWith('{')) {
    return [...(ours.before ? [ours.before.trimEnd()] : []), rest]
  }
  const { json, words } = objectIn(rest)
  const found = { ...ours, lines: [ours.lines[0]!, json.trimEnd()], body: json }
  return [writtenSwap(json) ? found : { ...found, isCut: true }, words.replace(END, '')]
}

/** What the line has after the fence's name, when the block's JSON begins there. */
function jsonOf({ mark, after }: BlockStart): string {
  const at = after.indexOf('{')
  return at === -1 || (mark && !/poe2-(?:swap|atlas)\W*$/i.test(after.slice(0, at)))
    ? ''
    : after.slice(at)
}

/** The closing marks come right after the JSON, in its last line. */
function endsWithJson(line: string, { inside, mark }: Fence): string | null {
  const written = line.trimEnd()
  if (!written.endsWith(mark)) {
    return null
  }
  const body = fenced([...inside, written.replace(/(?:`+|~+)$/, '')])
  return isJson(body) ? body : null
}

/** A code in an item of a list, with its end in the same item. Any other is left as words. */
function isCodeOfItem(lines: readonly string[], at: number, mark: string): boolean {
  const code = lines.slice(at + 1)
  const end = code.findIndex((one) => isMark(one.trim(), mark))
  return end !== -1 && code.slice(0, end).every((one) => !/^\S/.test(one))
}

/** How far the JSON of a block without a fence can go. */
const MOST_LINES = 80
const QUOTED = /^[ \t]*>/
const ONLY_MARKS = /^\s*[`~*]*$/

/** Follows an answer line by line. What it keeps are its words, and the blocks it found. */
export class SwapReader {
  readonly kept: (string | Found)[] = []
  /** The end of the answer that nobody sees: it may be the beginning of a block. */
  isHeld = false
  private lines: string[]
  private readonly quoted = new QuotedText()
  private at = 0
  private fence: Fence | null = null
  private inList = false
  /** A paragraph right under a quote is still the quote's. */
  private inQuote = false

  constructor(
    source: string,
    private readonly how: 'arriving' | 'stopped' | 'finished'
  ) {
    this.lines = source.split('\n')
    for (; this.at < this.lines.length && !this.isHeld; this.at += 1) {
      this.readLine(this.lines[this.at]!)
    }
    if (this.fence?.ours && how === 'arriving') {
      this.kept.push(...(this.fence.ours.before.trim() ? [this.fence.ours.before] : []))
    } else if (this.fence?.ours) {
      this.kept.push(...unclosed(this.fence.ours, this.fence.inside, how === 'stopped'))
    }
  }

  private readonly nextSaid = (): string | undefined => {
    for (let at = this.at + 1; at < this.lines.length; at += 1) {
      if (this.lines[at]!.trim()) {
        return this.lines[at]
      }
    }
    return undefined
  }

  private hold(shown: string): void {
    this.isHeld = true
    this.kept.push(...(shown.trim() ? [shown] : []))
  }

  private words(whole: string): void {
    this.quoted.add(withoutEnd(whole))
    this.kept.push(whole)
  }

  private readLine(whole: string): void {
    const line = withoutEnd(whole)
    const { inList } = this
    const isQuote = QUOTED.test(line) || (this.inQuote && line.trim() !== '')
    if (this.fence) {
      const other = this.fence.isApp
        ? startIn(line, this.nextSaid, { inList, inQuote: isQuote })
        : null
      if (!other?.isApp || !other.mark) {
        this.readInside(whole, this.fence)
        return
      }
      // It ends another that never closed: its JSON has no such line.
      this.kept.push(
        ...(this.fence.ours
          ? unclosed(this.fence.ours, this.fence.inside, this.how === 'stopped')
          : [])
      )
      this.fence = null
    }
    this.inList = isItem(line) || (inList && !/^\S/.test(line))
    if (this.at === this.lines.length - 1) {
      // Kept back until it says what it is; what was shown is never taken away.
      const shown = shownOfLast(line, this.how, this.inList)
      if (shown !== null) {
        this.hold(shown)
        return
      }
    }
    const start = startIn(line, this.nextSaid, { inList: this.inList, inQuote: isQuote })
    this.inQuote = isQuote && !start?.mark
    if (start?.isSwap) {
      this.readSwap(whole, start)
    } else if (start && (start.isApp || !start.inList || this.isCodeOfItem(start.mark))) {
      this.kept.push(whole)
      const written = jsonOf(start)
      const { json } = objectIn(written)
      const isWhole = isJson(json) && END.test(written.slice(json.length))
      this.fence = isWhole ? null : { mark: start.mark, ours: null, inside: [], isApp: start.isApp }
    } else {
      this.words(whole)
    }
  }

  private isCodeOfItem(mark: string): boolean {
    return isCodeOfItem(this.lines, this.at, mark)
  }

  private readInside(whole: string, fence: Fence): void {
    const line = withoutEnd(whole)
    const { ours, inside, mark } = fence
    const closes = isMark(line.trim(), mark)
    if (!ours) {
      this.kept.push(whole)
      this.fence = closes ? null : fence
      return
    }
    ours.lines.push(whole)
    const body = closes ? fenced(inside) : endsWithJson(line, fence)
    if (body === null) {
      inside.push(whole)
    } else {
      this.kept.push({ ...ours, body })
      this.fence = null
    }
  }

  /** What comes after a block in its own line, or after one without a fence, is read as any other. */
  private goOnWith(words: string, last: number): void {
    const isMore =
      this.how === 'arriving' && last === this.lines.length - 1 && ONLY_MARKS.test(words)
    if (words.trim() && !isMore) {
      this.lines = this.lines
        .slice(0, this.at + 1)
        .concat(words.split('\n'), this.lines.slice(last + 1))
    } else {
      this.at = last
    }
  }

  private readSwap(whole: string, start: BlockStart): void {
    const { before, mark } = start
    this.quoted.add(before)
    const ours: Ours = { lines: [whole], before, isQuoted: this.quoted.here() }
    const json = jsonOf(start)
    const inLine = objectIn(json)
    const after = json.slice(inLine.json.length)
    if (isJson(inLine.json) && (!mark || after.trim())) {
      const words = after.replace(END, '')
      const said = whole.slice(0, whole.length - words.length)
      this.kept.push({ ...ours, lines: words.trim() ? [said] : [whole], body: inLine.json })
      this.goOnWith(words, this.at)
      return
    }
    if (mark) {
      this.fence = { mark, ours, inside: json ? [json] : [], isApp: true }
      return
    }
    if (
      json
        .trimEnd()
        .replace(/\*{1,3}$/, '')
        .endsWith('}')
    ) {
      this.kept.push({ ...ours, body: json.trimEnd().replace(/\*{1,3}$/, '') })
      return
    }
    if (!json && this.nextSaid() === undefined) {
      if (this.how === 'arriving') {
        this.hold(before)
      } else {
        this.kept.push(whole)
      }
      return
    }
    // One left open in an interrupted answer takes all the rest with it.
    const end = this.how === 'stopped' ? this.lines.length : this.at + 1 + MOST_LINES
    const next = this.lines.slice(this.at + 1, end)
    const rest = [json, ...next]
    const all = objectIn(fenced(rest).trimStart())
    if (this.how === 'arriving' && !isJson(all.json) && !all.words) {
      this.hold(before)
      return
    }
    const parts = unclosed(ours, rest, this.how === 'stopped')
    const words = parts.length > 1 ? parts.pop() : ''
    this.kept.push(...parts)
    this.goOnWith(typeof words === 'string' ? words : '', this.at + next.length)
  }
}
