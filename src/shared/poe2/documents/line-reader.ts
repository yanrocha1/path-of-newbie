import { fieldNamed, type Field } from './document-names'
import { readPicture } from './document-picture'
import { DOCUMENT_LIMITS as MOST, type Picture, type Problem, type Words } from './document-types'
import { cutTo, leavesSpoilerOpen, readWords, visible } from './document-words'

type Mutable<Of> = { -readonly [Key in keyof Of]: Of[Key] }
/** The same, while its lists still grow. */
export type Growing<Of, Lists extends keyof Of> = Mutable<Omit<Of, Lists>> & {
  [Key in Lists]: Of[Key] extends readonly (infer One)[] ? One[] : never
}

/** `- `, `* `, `• `, `1. ` and `1) `, with a box to mark or not. */
export const ITEM = /^(?:[-*•–—+]|\d{1,3}[.)])\s+(?:\[[ xX]?\]\s*)?(.*)$/
/** Not by one expression: a long line of dashes would hold the whole app. */
export const isTableRule = (text: string): boolean => text.includes('--') && /^[\s:|-]+$/.test(text)
const FIELD = /^\*{0,2}([\p{L}][\p{L}\p{M} _-]{1,24}?)\*{0,2}\s*[:：]\*{0,2}\s*(.*)$/u
const NO = /^(?:n[ãa]o|no|false|0)(?![\p{L}\p{N}])/iu

export const saysNo = (value: string): boolean => NO.test(value)

export type Said = { readonly field: Field; readonly value: string }

export function readField(text: string): Said | null {
  const written = FIELD.exec(text)
  const field = written && fieldNamed(written[1]!)
  return field ? { field, value: written[2]!.trim() } : null
}

/** What every kind of line needs: where it is, what is wrong, and whether a spoiler is still open. */
export class LineReader {
  readonly problems: Problem[] = []
  line = 0
  private hidden = false
  private pictures = 0

  tell(what: Problem['what'], about?: string): void {
    if (this.problems.length < MOST.problems) {
      this.problems.push({
        line: this.line,
        what,
        ...(about !== undefined && { about: cutTo(visible(about), 80) })
      })
    }
  }

  words(text: string, most: number = MOST.line): Words {
    return readWords(cutTo(text, most), (written) => this.tell('bad-link', written))
  }

  /** One that is no picture of ours leaves the one that was there. */
  picture(value: string, before: Picture | null): Picture | null {
    // The sign of a spoiler left open hides the picture too.
    const isHidden = this.hidden
    this.continued(value)
    const picture = this.pictures < MOST.pictures ? readPicture(value) : null
    if (!picture) {
      this.tell('bad-picture', value)
      return before
    }
    this.pictures += 1
    return isHidden ? { ...picture, spoiler: true } : picture
  }

  beginPiece(): void {
    this.hidden = false
  }

  /** A spoiler left open goes on hiding in the lines that follow, up to the next piece. */
  continued(text: string): string {
    if (text === '') {
      return text
    }
    const written = this.hidden ? `||${text}` : text
    this.hidden = leavesSpoilerOpen(written)
    return written
  }

  paragraph(into: Words[], text: string): void {
    if (into.length < MOST.paragraphs) {
      into.push(this.words(this.continued(text)))
    }
  }
}
