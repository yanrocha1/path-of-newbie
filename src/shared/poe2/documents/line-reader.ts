import { fieldNamed, type Field } from './document-names'
import { asksForPicture, readCaption, readPicture } from './document-picture'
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

/** `label`: the name of the field as it was written. */
export type Said = { readonly field: Field; readonly label: string; readonly value: string }

/** `[imagem] name | caption`, `[imagem: name | caption]` and `![caption](name)`: a weak AI writes the
 *  line of a picture as the head of a piece, or as Markdown. */
const SIGN = /^[#*>\s]{0,8}!?\[\s*(imagem|image|picture|figura)\s*([\]:：])(.*)$/iu
const MARKDOWN = /^!\[([^\]]*)\]\(([^)]+)\)$/

export function readPictureSign(text: string): Said | null {
  const [, caption, target] = MARKDOWN.exec(text.trim()) ?? []
  if (target !== undefined) {
    return { field: 'picture', label: 'imagem', value: `${target}${caption && ` | ${caption}`}` }
  }
  const [, label, sign, rest = ''] = SIGN.exec(text) ?? []
  if (!label) {
    return null
  }
  if (sign === ']') {
    const value = rest
      .replace(/^\s*[:：]/, '')
      .trim()
      .replace(/^\((.*)\)$/, '$1')
    // `[imagem] Title` of an old page is a piece, and not a picture.
    return asksForPicture(value) ? { field: 'picture', label, value } : null
  }
  const end = rest.lastIndexOf(']')
  const after = end === -1 ? '' : rest.slice(end + 1).replace(/^[\s|:]+/, '')
  const value = (end === -1 ? rest : rest.slice(0, end)).trim()
  return { field: 'picture', label, value: after ? `${value} | ${after}` : value }
}

export function readField(text: string): Said | null {
  const sign = readPictureSign(text)
  if (sign) {
    return sign
  }
  const written = FIELD.exec(text)
  const field = written && fieldNamed(written[1]!)
  return field ? { field, label: written[1]!, value: written[2]!.trim() } : null
}

/** `- imagem: name`: the same weak AI makes an item of it. Words that only begin like one stay an item. */
export function readPictureItem(item: string): Said | null {
  const said = readField(item)
  return said?.field === 'picture' && asksForPicture(said.value) ? said : null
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

  /** What is no picture goes `into` the words around it: nothing the AI wrote is lost. */
  picture(said: Said, before: Picture | null, into: Words[]): Picture | null {
    // The sign of a spoiler left open hides the picture too, and its words.
    const isHidden = this.hidden
    this.continued(said.value)
    const inSight = (words: Words): Words =>
      isHidden
        ? [
            {
              kind: 'spoiler',
              spans: words.flatMap((span) => (span.kind === 'spoiler' ? span.spans : [span]))
            }
          ]
        : words
    const say = (words: Words): void => {
      if (words.length > 0 && into.length < MOST.paragraphs) {
        into.push(words)
      }
    }
    const caption = readCaption(said.value)
    const captionLeft = caption.length > 0 ? inSight(caption) : []
    const whole = (): Words => [
      { kind: 'text', text: `${said.label}: ` },
      ...inSight(this.words(said.value))
    ]
    const isAsked = asksForPicture(said.value)
    const picture = this.pictures < MOST.pictures ? readPicture(said.value) : null
    if (!picture || (before && !isAsked)) {
      if (isAsked || caption.length > 0) {
        this.tell('bad-picture', said.value)
      }
      say(isAsked ? captionLeft : whole())
      return before
    }
    if (before) {
      say(before.instead ?? before.caption)
    }
    this.pictures += 1
    return {
      ...picture,
      caption: captionLeft,
      spoiler: isHidden || picture.spoiler,
      at: into.length,
      ...(!isAsked && { instead: whole() })
    }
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
