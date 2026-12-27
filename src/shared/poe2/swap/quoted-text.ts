/** What opens, closes or matters inside a quote, a page's comment or a page's code. */
const PIECE =
  /<!--|-->|<(\/?)(blockquote|q|pre|code|details)\b|["'\u201c\u201d\u2018\u2019\u00ab\u00bb]/gi
const CLOSED_BY = new Map([
  ['"', '"'],
  ["'", "'"],
  ['\u201c', '\u201d'],
  ['\u2018', '\u2019'],
  ['\u00ab', '\u00bb']
])
const BEFORE_OPENING = /[\s([{*_>\u2014-]/
const LETTER = /[\p{L}\p{N}]/u

/** Whether the first mark that comes after ends the quotation; false until one does. */
type Wait = { readonly ending: string; ends: boolean }

/** Follows an answer line by line, to tell whether what comes next is someone else's words. */
export class QuotedText {
  private inComment = false
  private tags = 0
  /** The mark that ends the open quotation. */
  private ending: string | null = null
  private waiting: Wait[] = []

  /** One line of plain words; code never comes here. */
  add(line: string): void {
    const words = line.replace(/`[^`]*`/g, ' ')
    for (const { 0: piece, 1: slash, index } of words.matchAll(PIECE)) {
      if (this.inComment) {
        this.inComment = piece !== '-->'
      } else if (piece === '<!--') {
        this.inComment = true
      } else if (piece.startsWith('<')) {
        this.tags = Math.max(0, this.tags + (slash ? -1 : 1))
      } else {
        this.mark(piece, words[index - 1] ?? ' ', words[index + 1] ?? ' ')
      }
    }
  }

  private mark(piece: string, before: string, after: string): void {
    const mayOpen = CLOSED_BY.has(piece) && BEFORE_OPENING.test(before)
    // Between a space and a word it begins another quotation, and inside a word it is an apostrophe.
    const mayClose =
      !(piece === '"' && mayOpen && LETTER.test(after)) &&
      !(/['\u2019]/.test(piece) && LETTER.test(after))
    if (mayOpen || mayClose) {
      this.waiting = this.waiting.filter((wait) => {
        const isItsMark = piece === wait.ending || CLOSED_BY.get(piece) === wait.ending
        if (isItsMark) {
          wait.ends = piece === wait.ending && mayClose
        }
        return !isItsMark
      })
    }
    if (piece === this.ending && mayClose) {
      this.ending = null
    } else if (this.ending === null && mayOpen) {
      this.ending = CLOSED_BY.get(piece) ?? null
    }
  }

  /** Answers once the whole text was read: a quotation nobody closed was only a loose mark. */
  here(): () => boolean {
    if (this.inComment || this.tags > 0) {
      return () => true
    }
    if (this.ending === null) {
      return () => false
    }
    const wait: Wait = { ending: this.ending, ends: false }
    this.waiting.push(wait)
    return () => wait.ends
  }
}
