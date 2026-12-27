// Where a block of the app begins in a line, when the AI did not give it a line of its own.

export const SWAP_BLOCK = 'poe2-swap'
const NAMES = [SWAP_BLOCK, 'poe2-atlas']

/** Four spaces, a tab or a `>` make it code or a quote, which are never a suggestion. */
const FENCE = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/
const LIST_MARK = String.raw`(?:[-*+]|\d{1,9}[.)])`
/** Everything before what an item of a list says. */
const ITEM = new RegExp(String.raw`^[ \t]*(?:${LIST_MARK}[ \t]+)+`)
const STUCK_FENCE = /(?<![`~])(`{3,}|~{3,})[ \t]*poe2-(?:swap|atlas)(?![\w-])/i
/** The name alone or in bold. */
const BARE = /(?<![\w`*-])\*{0,3}poe2-swap(?![\w-])\*{0,3}/i
/** After other words, the name alone can be more of them. */
const JSON_BEGINS = /^\{\s*(?:"|$)/
const CODE_MARKS = /`/g

export type BlockStart = {
  /** The answer's own words before it, in the same line. */
  readonly before: string
  /** Empty without a fence. */
  readonly mark: string
  /** What the line has after the fence, or after the name when there is no fence. */
  readonly after: string
  readonly isSwap: boolean
  /** Of the app: another one that begins ends it, when it was left open. */
  readonly isApp: boolean
  readonly inList: boolean
}

const namesIn = (info: string): string[] => info.toLowerCase().split(/[^a-z0-9-]+/)

/** In the middle of a code of one line. */
const isInCode = (before: string): boolean => (before.match(CODE_MARKS)?.length ?? 0) % 2 === 1

/** The words and what is in the line's place, without the marks of a list. */
function splitItem(
  line: string,
  inList: boolean
): { readonly lead: string; readonly said: string } {
  const lead = ITEM.exec(line)?.[0] ?? (inList ? (/^[ \t]*/.exec(line)?.[0] ?? '') : '')
  return { lead, said: line.slice(lead.length) }
}

export const isItem = (line: string): boolean => ITEM.test(line)

/** `nextSaid` gives the next line that says something, or undefined when there is none. */
export function startIn(
  line: string,
  nextSaid: () => string | undefined,
  { inList, inQuote }: { readonly inList: boolean; readonly inQuote: boolean }
): BlockStart | null {
  const { lead, said } = splitItem(line, inList)
  const [, mark, info = ''] = FENCE.exec(said) ?? []
  const place = { before: '', inList: lead.trim() !== '' }
  if (mark) {
    const names = namesIn(info)
    const isSwap = names.includes(SWAP_BLOCK)
    return {
      ...place,
      mark,
      after: info,
      isSwap,
      isApp: NAMES.some((name) => names.includes(name))
    }
  }
  if (inQuote || (lead === '' && /^(?: {4}| {0,3}\t)/.test(line))) {
    return null
  }
  const jsonAfter = (after: string): string =>
    (after.trim() ? after : (nextSaid() ?? '{')).trimStart()
  const stuck = STUCK_FENCE.exec(said)
  if (stuck && !isInCode(said.slice(0, stuck.index))) {
    const [whole, marks = ''] = stuck
    const after = said.slice(stuck.index + whole.length)
    return jsonAfter(after).startsWith('{')
      ? {
          before: said.slice(0, stuck.index).trim() ? lead + said.slice(0, stuck.index) : '',
          mark: marks,
          after: whole.slice(marks.length) + after,
          isSwap: whole.toLowerCase().endsWith(SWAP_BLOCK),
          isApp: true,
          inList: place.inList
        }
      : null
  }
  const bare = BARE.exec(said)
  if (!bare) {
    return null
  }
  const words = said.slice(0, bare.index)
  const after = said
    .slice(bare.index + bare[0].length)
    .trimStart()
    .replace(/^:?\*{0,3}/, '')
    .trimStart()
  const json = jsonAfter(after)
  const isOurs = words.trim() ? JSON_BEGINS.test(json) : json.startsWith('{')
  return isOurs && !isInCode(words)
    ? {
        before: words.trim() ? lead + words : '',
        mark: '',
        after,
        isSwap: true,
        isApp: true,
        inList: place.inList
      }
    : null
}

/** A last line that may still become the block's first. */
const ARRIVING = /^ {0,3}(?:`{1,2}|~{1,2}|(?:`{3,}|~{3,}) {0,3}p?o?e?2?-?s?w?a?p?|\**poe2-[^\n]*)$/i
/** The same, in an answer that stopped there: only what can be no other's name. */
const STOPPED = /^ {0,3}(?:(?:`{3,}|~{3,}) {0,3}|\**)poe2-(?:s(?:w(?:ap?)?)?)?$/i
/** Too little to know: the marks of a list, or of words in bold, or the name's first letters. */
const TOO_SOON = new RegExp(
  String.raw`^[ \t]*(?:${LIST_MARK}[ \t]+)*(?:[-+]|\d{1,9}[.)]?|\*{1,3}(?:p|po|poe|poe2)?|p|po|poe|poe2)?$`,
  'i'
)
/** The end of a line of words, where the block may begin. */
const TAIL = /(?<![`~])(`+|~{3,})[ \t]*([\w-]*)$/
const BARE_TAIL =
  /(?<![\w`*-])(?:\*{1,3}(?:p|po|poe|poe2)?|\*{0,3}(poe2-[\w-]*)\*{0,3}:?\*{0,3}[ \t]*)$/i

/** The Atlas has its own reader for the rest of its name. */
const canBeOurs = (name: string): boolean => SWAP_BLOCK.startsWith(name.toLowerCase())

/** What of the last line can be shown while more may come, or when it stopped there: null for all. */
export function shownOfLast(
  line: string,
  how: 'arriving' | 'stopped' | 'finished',
  inList: boolean
): string | null {
  const { lead, said } = splitItem(line, inList)
  if ((how === 'finished' ? STOPPED : ARRIVING).test(said)) {
    return ''
  }
  if (how === 'arriving' && line.trim() !== '' && TOO_SOON.test(line)) {
    return ''
  }
  if (lead === '' && /^(?: {4}| {0,3}\t|[ \t]*>)/.test(line)) {
    return null
  }
  const upTo = (at: number): string => lead + said.slice(0, at)
  const tail = TAIL.exec(said)
  if (tail && !isInCode(said.slice(0, tail.index))) {
    const [, marks = '', name = ''] = tail
    const isFence = marks.length >= 3
    if (how === 'finished') {
      return isFence && /^poe2-./i.test(name) && canBeOurs(name) ? upTo(tail.index) : null
    }
    if (isFence ? canBeOurs(name) : how === 'arriving' && name === '') {
      return upTo(tail.index)
    }
  }
  const bare = how === 'arriving' ? BARE_TAIL.exec(said) : null
  return bare &&
    !isInCode(said.slice(0, bare.index)) &&
    NAMES.some((name) => name.startsWith((bare[1] ?? '').toLowerCase()))
    ? upTo(bare.index)
    : null
}
