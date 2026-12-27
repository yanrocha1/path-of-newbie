import { isWebPage } from '../web/web-address'
import type { Span, Words } from './document-types'

/** Never drawn, and able to hide or turn around what is: control signs, marks of direction, and
 *  signs without width. */
const UNSEEN =
  // oxlint-disable-next-line no-control-regex -- these are the ones to take out.
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g

export const visible = (text: string): string => text.replace(UNSEEN, '')

/** Half a letter left by a cut is no letter. */
export const cutTo = (text: string, most: number): string =>
  text.length > most ? `${visible(text.slice(0, most - 1)).trimEnd()}…` : text

/** A link of a page is a common https site: no address of this PC, no name before "@", no port. */
export function safeLink(written: string): string | null {
  const text = written.trim()
  if (!/^https:\/\//i.test(text) || !isWebPage(text)) {
    return null
  }
  const url = new URL(text)
  return url.username || url.password || url.port ? null : url.href
}

const UNSURE = /\s*(?:\[\s*\?\s*\]|\((?:n[ãa]o confirmad[oa]|unconfirmed|not confirmed)\))/gi

/** Takes the sign of what was not confirmed out of the words. */
export function readUnsure(text: string): { readonly text: string; readonly unsure: boolean } {
  const without = text.replace(UNSURE, '')
  return { text: without, unsure: without !== text }
}

/** `||` turns the hiding on and off. One that is never closed hides to the end. */
export const leavesSpoilerOpen = (text: string): boolean => text.split('||').length % 2 === 0

/** The parts of `a | b | c`; the sign of a spoiler and what is inside it are of one part. */
export function splitParts(text: string): readonly string[] {
  const parts = ['']
  let hidden = false
  for (let at = 0; at < text.length; at += 1) {
    if (text.startsWith('||', at)) {
      hidden = !hidden
      parts[parts.length - 1] += '||'
      at += 1
    } else if (text[at] === '|' && !hidden) {
      parts.push('')
    } else {
      parts[parts.length - 1] += text[at]
    }
  }
  return parts.map((part) => part.trim())
}

const plain = (text: string): string => text.replaceAll('**', '').replaceAll('`', '')

function add(spans: Span[], kind: 'text' | 'strong' | 'name', written: string): void {
  const text = kind === 'name' ? plain(written).trim() : plain(written)
  const last = spans.at(-1)
  if (text === '') {
    return
  }
  if (last && last.kind === kind && kind !== 'name') {
    spans[spans.length - 1] = { kind, text: last.text + text }
  } else {
    spans.push({ kind, text })
  }
}

const MARKS = /\*\*|\{|\[|https:\/\//g
const NAME_LENGTH = 80

/** One mark at `at`, and where what it holds ends; null when it is only a sign in the text. */
function markAt(
  text: string,
  at: number,
  onBadLink: (written: string) => void
): { readonly span: Span | null; readonly end: number } | null {
  if (text.startsWith('**', at)) {
    const end = text.indexOf('**', at + 2)
    return end > at + 2
      ? { span: { kind: 'strong', text: plain(text.slice(at + 2, end)) }, end: end + 2 }
      : { span: null, end: at + 2 }
  }
  if (text[at] === '{') {
    const end = text.slice(at, at + NAME_LENGTH + 2).indexOf('}')
    const name = end === -1 ? '' : plain(text.slice(at + 1, at + end)).trim()
    return name ? { span: { kind: 'name', text: name }, end: at + end + 1 } : null
  }
  if (text[at] === '[') {
    const link = /^\[([^[\]]{1,200})\]\(\s*([^\s()<>]{1,2000})\s*\)/.exec(
      text.slice(at, at + 2_300)
    )
    if (!link) {
      return null
    }
    const [all, words, written] = link
    const url = safeLink(written!)
    if (!url) {
      onBadLink(written!)
    }
    const said = plain(words!)
    return {
      span: url ? { kind: 'link', text: said, url } : { kind: 'text', text: said },
      end: at + all.length
    }
  }
  const [written] = /^[^\s<>"'|)\]}]+/.exec(text.slice(at, at + 2_000)) ?? ['']
  const bare = written.replace(/[.,;:!?*]+$/, '')
  const url = safeLink(bare)
  return url
    ? {
        span: { kind: 'link', text: new URL(url).hostname.replace(/^www\./, ''), url },
        end: at + bare.length
      }
    : null
}

function readOpen(text: string, onBadLink: (written: string) => void): Words {
  const spans: Span[] = []
  let from = 0
  MARKS.lastIndex = 0
  for (let found = MARKS.exec(text); found; found = MARKS.exec(text)) {
    const mark = markAt(text, found.index, onBadLink)
    if (!mark) {
      continue
    }
    add(spans, 'text', text.slice(from, found.index))
    if (mark.span?.kind === 'link') {
      spans.push(mark.span)
    } else if (mark.span && mark.span.kind !== 'spoiler') {
      add(spans, mark.span.kind, mark.span.text)
    }
    from = mark.end
    MARKS.lastIndex = mark.end
  }
  add(spans, 'text', text.slice(from))
  return spans
}

export function readWords(text: string, onBadLink: (written: string) => void = () => {}): Words {
  return text
    .trim()
    .split('||')
    .flatMap((part, at): Words => {
      const spans = readOpen(part, onBadLink)
      return at % 2 === 0 ? spans : spans.length > 0 ? [{ kind: 'spoiler', spans }] : []
    })
}

/** The words in one line of plain text. What is a spoiler gives place to `hidden`. */
export function sayWords(words: Words, hidden: string | null): string {
  return words
    .map((span) => (span.kind === 'spoiler' ? (hidden ?? sayWords(span.spans, null)) : span.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}
