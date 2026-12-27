// Where a block of steps ends when the AI did not write it well. What is not the block's own JSON is
// the answer going on, and none of it may be lost.

const MOST_LETTERS = 20_000

export type AtlasBlockLines = {
  readonly json: string
  /** What it says; null when it cannot be used. */
  readonly said: unknown
  /** Words inside it, which a missing end would have swallowed. */
  readonly words: readonly string[]
  readonly isWhole: boolean
  readonly isClosed: boolean
  readonly length: number
  /** What comes after its end in its last line. */
  readonly rest: string
}

type How = {
  readonly mark: string
  readonly arriving: boolean
  readonly unquoted: (line: string) => string
  readonly closes: (written: string, mark: string) => boolean
  /** The line at this place begins another code. */
  readonly isStart: (at: number) => boolean
}

const ONLY_MARKS = /^[\s{}[\],:]*$/
/** Without texts, a JSON has no other letter than these: any other is the answer's own words. */
const OUTSIDE_TEXTS = /[\s{}[\],:\d.+\-Etruefalsn]/
/** A quote inside a text can miss its mark: it ends the text only before what can follow one. */
const TEXT = String.raw`"(?:[^"\\]|\\(?:.|$)|"(?!\s*(?:[}\]]|,\s*(?:"|$)|$)))*(?:"|$)`
const NAMES = ['tree', 'title', 'steps', 'point', 'option', 'reason', 'gate']
/** The words, whole or cut short at the end of the line. */
const cutShort = (words: readonly string[]): string =>
  `(?:${words.flatMap((word) => Array.from(word, (_, at) => word.slice(0, at + 1))).join('|')})$`
const VALUE = String.raw`${TEXT}|-?\d[\d.]*|-$|true|false|null|${cutShort(['true', 'false', 'null'])}|(?=[{}[\],]|$)`
/** One piece of the block's JSON; the last one of a line can be cut short anywhere. */
const TOKEN = new RegExp(
  String.raw`\s*(?:[{}[\],]|"(?:${NAMES.join('|')})"\s*(?:$|:\s*(?:${VALUE}))|"(?:$|${cutShort(NAMES)}))\s*`,
  'sy'
)

/** Where the JSON object that begins the lines ends; `more` while it can still go on. */
function endOfJson(
  written: readonly string[],
  isEnd: (at: number) => boolean
): { readonly at: number; readonly column: number } | 'more' | 'broken' {
  let depth = 0
  let inText = false
  for (const [at, line] of written.entries()) {
    if (isEnd(at)) {
      return 'broken'
    }
    for (let column = 0; column < line.length; column += 1) {
      const letter = line[column] ?? ''
      if (inText) {
        if (letter === '\\') {
          column += 1
        } else if (letter === '"') {
          inText = false
        }
      } else if (letter === '"' && depth > 0) {
        inText = true
      } else if (!OUTSIDE_TEXTS.test(letter) || (depth === 0 && !/[\s{]/.test(letter))) {
        return 'broken'
      } else if (letter === '{' || letter === '[') {
        depth += 1
      } else if (letter === '}' || letter === ']') {
        depth -= 1
        if (depth === 0) {
          return { at, column: column + 1 }
        }
      }
    }
  }
  return 'more'
}

function parsed(json: string): { readonly value: unknown } | null {
  try {
    return { value: JSON.parse(json) }
  } catch {
    return null
  }
}

/** What a line has after the block's JSON; all of it when it has none of its names. */
function wordsAfterJson(written: string): string {
  let end = 0
  let hasName = false
  TOKEN.lastIndex = 0
  for (let token = TOKEN.exec(written); token; token = TOKEN.exec(written)) {
    end = TOKEN.lastIndex
    hasName ||= token[0].includes('"')
    if (end === written.length) {
      return ''
    }
  }
  return hasName ? written.slice(end) : written
}

/** `lines` begins with what comes after the block's name in its own line. */
export function readBlock(lines: readonly string[], how: How): AtlasBlockLines {
  const { mark, arriving, unquoted, closes, isStart } = how
  const written = lines.map(unquoted)
  const isClosing = (at: number): boolean => mark !== '' && closes(written[at] ?? '', mark)
  /** Its end, cut short. */
  const isClosingCut = (one: string): boolean => one !== '' && mark.startsWith(one)
  const found = endOfJson(written, (at) => isClosing(at) || isStart(at))
  const nothing = { json: '', said: null, words: [], isWhole: false, isClosed: false, rest: '' }
  if (found === 'more' && arriving) {
    return { ...nothing, length: lines.length }
  }

  const words: string[] = []
  let at = 0
  let json = ''
  let said: unknown = null
  let isWhole = false
  if (typeof found === 'object') {
    const last = written[found.at] ?? ''
    json = [...written.slice(0, found.at), last.slice(0, found.column)].join('\n').trim()
    const read = parsed(json)
    if (read) {
      isWhole = true
      said = json.length > MOST_LETTERS ? null : read.value
      at = found.at + 1
      const rest = last.slice(found.column).trim()
      const [run = ''] = /^(?:`+|~+)/.exec(rest) ?? []
      if (!mark || (run && closes(run, mark))) {
        const after = rest.slice(run.length).trim()
        return { json, said, words, isWhole, isClosed: true, length: at, rest: after }
      }
      if (ONLY_MARKS.test(rest)) {
        said = rest ? null : said
      } else if (!isClosingCut(rest)) {
        words.push(rest)
      }
    }
  }
  if (!isWhole) {
    const closing = written.findIndex((_, one) => isClosing(one) || isStart(one))
    const inside = written.slice(0, Math.max(closing, 0)).join('\n').trim()
    // Closed, and an object from end to end: its own mistakes are not the answer's words.
    if (closing !== -1 && isClosing(closing) && /^\{[\s\S]*\}$/.test(inside)) {
      return { ...nothing, isClosed: true, length: closing + 1 }
    }
    if (typeof found === 'object') {
      const after = wordsAfterJson((written[found.at] ?? '').slice(found.column).trim())
      words.push(...(after ? [after] : []))
      at = found.at + 1
    }
  }
  for (; at < lines.length; at += 1) {
    const line = written[at] ?? ''
    const raw = lines[at] ?? ''
    if (isClosing(at)) {
      return { json, said, words, isWhole, isClosed: true, length: at + 1, rest: '' }
    }
    if (isClosingCut(line)) {
      at += 1
      break
    }
    if (isStart(at)) {
      break
    }
    if (ONLY_MARKS.test(line)) {
      if (words.length > 0) {
        words.push(raw)
      } else {
        said = line ? null : said
      }
      continue
    }
    const after = isWhole ? line : wordsAfterJson(line)
    if (after) {
      words.push(after === line ? raw : after)
    }
  }
  return { json, said, words, isWhole, isClosed: false, length: at, rest: '' }
}
