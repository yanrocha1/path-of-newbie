import { readBlock } from './atlas-block-lines'

/** What the AI writes at the end of an answer to propose steps. The person sees a card instead. */
export const ATLAS_BLOCK = 'poe2-atlas'

export type AtlasBlockRead = {
  /** The answer without the block, whole or still arriving. */
  readonly text: string
  /** What the block says, not checked yet; undefined without one, null when it cannot be used. */
  readonly suggestion: unknown
  /** The answer stopped inside the block, which then says nothing. */
  readonly isCut?: true
}

/** Spaces, quotes and list marks before a fence. */
const LEAD = String.raw`(?:[\s>]|[-*+](?=[ \t])|\d{1,9}[.)](?=[ \t]))*`
const FENCE = new RegExp(String.raw`^(${LEAD})(\x60{3,}|~{3,})[ \t]*([^\s\x60{]*)([^\x60]*)$`)
/** The last line can still become the block's first one. */
const ARRIVING = new RegExp(String.raw`^${LEAD}(?:\x60{1,3}|~{1,3})[ \t]*([\w-]*)$`)
/** The same after other words, where fewer marks are more likely an inline code. */
const ARRIVING_AFTER = /(?:`{3,}|~{3,})[ \t]*([\w-]*)$/
const ONLY_LEAD = new RegExp(`^${LEAD}$`)
/** Also stuck to the words before it, or to its own JSON. */
const OURS = /(`{3,}|~{3,})[ \t]*poe2-atlas(?![\w-])(.*)$/s
/** Without a fence it counts only with its JSON right after. */
const BARE =
  /(?<![\w`*-])(?:`{0,2}|\*{0,3})poe2-atlas(?:`{0,2}|\*{0,3}):?\*{0,3}[ \t]*:?[ \t]*(\{.*)?$/s
/** Another code that begins after some words, with its JSON right after. */
const OTHER = /(`{3,}|~{3,})[ \t]*(?:json\w*)?[ \t]*(\{.*)?$/is

type Fence = { readonly lead: string; readonly mark: string; readonly name: string }

function fenceOf(line: string): Fence | null {
  const [, lead = '', mark = '', name = ''] = FENCE.exec(line) ?? []
  return mark ? { lead, mark, name } : null
}

const isOutside = (lead: string): boolean => /^ {0,3}$/.test(lead)
const unquoted = (line: string): string => line.replace(/^[\s>]+/, '').trimEnd()

function closes(written: string, mark: string): boolean {
  return written.startsWith(mark) && /^(?:`+|~+)$/.test(written)
}

/** The same steps under another name, as ```json. */
function looksLikeSteps(written: string): boolean {
  return (
    written.startsWith('{') && ['tree', 'steps', 'point'].every((n) => written.includes(`"${n}"`))
  )
}

/** How far to look for the first names of the steps. */
const FIRST_LINES = 8
/** The first names of the steps, under any name of code: enough for a code that has no end. */
const STEPS_BEGIN =
  /^\{\s*(?:"title"\s*:\s*"(?:[^"\\]|\\.)*"\s*,\s*)?(?:"tree"\s*:|"steps"\s*:\s*\[\s*\{\s*"point")/s
const beginsSteps = (inside: string): boolean =>
  STEPS_BEGIN.test(inside) ||
  (inside.startsWith('{') && '{"tree":'.startsWith(inside.replace(/\s/g, '')))
/** Without a fence, the name alone can be the answer's words. */
const JSON_BEGINS = /^\{[ \t]*(?:["\n]|$)/

type Opening = {
  /** The words it is stuck to. */
  readonly before: string
  /** Empty without a fence. */
  readonly mark: string
  /** What comes after its name in the same line. */
  readonly rest: string
  /** Of another name: it counts only when it has the steps. */
  readonly other?: true
}

/** Where a block of ours begins in this line, alone in it or stuck to other words. */
function openingIn(lines: readonly string[], at: number): Opening | null {
  const line = lines[at] ?? ''
  const next = lines.slice(at + 1).find((one) => unquoted(one) !== '')
  const isNothingAfter = next === undefined
  const isJsonAfter = (rest: string): boolean =>
    (rest.trim() || unquoted(next ?? '')).startsWith('{') || (isNothingAfter && !rest.trim())
  const ours = OURS.exec(line)
  if (ours) {
    const [, mark = '', said = ''] = ours
    const before = line.slice(0, ours.index)
    const rest = said.replace(/^[ \t]*json(?!\w)/i, '')
    const isAlone = ONLY_LEAD.test(before) && !rest.includes('`')
    return isAlone || isJsonAfter(rest) ? { before, mark, rest } : null
  }
  const bare = BARE.exec(line)
  if (bare && (bare[1] || isJsonAfter(''))) {
    return { before: line.slice(0, bare.index), mark: '', rest: bare[1] ?? '' }
  }
  const other = OTHER.exec(line)
  const before = line.slice(0, other?.index)
  // A code that begins the line is read whole, as a code.
  return other && (other[2] || !ONLY_LEAD.test(before)) && isJsonAfter(other[2] ?? '')
    ? { before, mark: other[1] ?? '', rest: other[2] ?? '', other: true }
    : null
}

/** What a block has after its name, as far as its first names. */
function insideFrom(lines: readonly string[], at: number, rest: string): string {
  return [rest, ...lines.slice(at + 1, at + 1 + FIRST_LINES)].map(unquoted).join('\n').trim()
}

function isStart(lines: readonly string[], at: number): boolean {
  const opening = openingIn(lines, at)
  return (
    fenceOf(lines[at] ?? '') !== null ||
    (opening !== null && (!opening.other || beginsSteps(insideFrom(lines, at, opening.rest))))
  )
}

/** Where a code ends that is not ours: `length` lines, whether it was closed, and what it has. */
function readCode(
  lines: readonly string[],
  { lead, mark }: Fence
): { length: number; isClosed: boolean; hasSteps: boolean } {
  if (isOutside(lead)) {
    const length = lines.findIndex((one) => /^ {0,3}\S/.test(one) && closes(one.trim(), mark))
    const code = length === -1 ? lines : lines.slice(0, length)
    return {
      length: code.length,
      isClosed: length !== -1,
      hasSteps: looksLikeSteps(code.join('\n').trim())
    }
  }
  const closing = lines.findIndex((one) => closes(unquoted(one), mark))
  const written = lines.slice(0, Math.max(closing, 0)).map(unquoted).join('\n').trim()
  if (looksLikeSteps(written)) {
    return { length: closing, isClosed: true, hasSteps: true }
  }
  // It ends with the quote or the list item it is in.
  const isWithin = lead.includes('>')
    ? (one: string): boolean => /^\s*>/.test(one)
    : (one: string): boolean => /^(?:\s|$)/.test(one)
  const isClosed = closing !== -1 && lines.slice(0, closing + 1).every(isWithin)
  return { length: isClosed ? closing : 0, isClosed, hasSteps: false }
}

/**
 * Reads the answer line by line, so code that only talks about the block stays as it is. `stopped`
 * says the answer was interrupted: a block it left open then takes all that comes after its start.
 */
export function readAtlasBlock(answer: string, arriving = false, stopped = false): AtlasBlockRead {
  const isPart = arriving || stopped
  if (!isPart && !/poe2|[`~]{3}/.test(answer)) {
    return { text: answer, suggestion: undefined }
  }
  const kept: string[] = []
  const source = answer.replace(/\r\n?/g, '\n')
  const lines = source.split('\n')
  /** Once it stopped, only a name that can be no other's. */
  const canBecomeOurs = (index: number, name: string): boolean =>
    index === lines.length - 1 &&
    ATLAS_BLOCK.startsWith(name) &&
    (isPart || name.startsWith('poe2'))
  // The first one counts, also when it is wrong: an answer has a single card.
  let first: { suggestion: unknown } | null = null
  let hasUnusable = false
  let isCut = false
  for (let index = 0; index < lines.length;) {
    const line = lines[index] ?? ''
    let opening = openingIn(lines, index)
    const fence = opening ? null : fenceOf(line)
    const code = fence && readCode(lines.slice(index + 1), fence)
    if (fence && !code?.isClosed && beginsSteps(insideFrom(lines, index, ''))) {
      opening = { before: fence.lead, mark: fence.mark, rest: '', other: true }
    }
    if (opening) {
      const inside = insideFrom(lines, index, opening.rest)
      const block = readBlock([opening.rest, ...lines.slice(index + 1)], {
        mark: opening.mark,
        arriving,
        unquoted,
        closes,
        isStart: (at) => at > 0 && isStart(lines, index + at)
      })
      const isUsedFor = opening.other
        ? beginsSteps(inside) || (block.isWhole && looksLikeSteps(block.json))
        : opening.mark || block.isWhole || isPart || JSON_BEGINS.test(inside)
      if (isUsedFor) {
        const { before } = opening
        const isAlone = ONLY_LEAD.test(before)
        const isOpen = stopped && !block.isClosed && !block.isWhole
        kept.push(...(isAlone ? [] : [before.trimEnd()]), ...(isOpen ? [] : block.words))
        isCut ||= isOpen
        const isOurs = !opening.other && opening.mark !== '' && isAlone && isOutside(before)
        const usable = isOurs && block.isClosed && block.words.length === 0
        if (isOurs) {
          first ??= { suggestion: usable ? block.said : null }
        }
        hasUnusable ||= !usable
        index += block.length
        if (block.rest) {
          index -= 1
          lines[index] = block.rest
        }
        continue
      }
    }
    if (!fence || !code) {
      if (!canBecomeOurs(index, ARRIVING.exec(line)?.[1] ?? '?')) {
        const tail = ARRIVING_AFTER.exec(line)
        kept.push(tail && canBecomeOurs(index, tail[1] ?? '?') ? line.slice(0, tail.index) : line)
      }
      index += 1
      continue
    }
    const { length, isClosed, hasSteps } = code
    const end = index + 1 + length + (isClosed ? 1 : 0)
    if (hasSteps && isClosed) {
      hasUnusable = true
    } else if (!canBecomeOurs(index, fence.name)) {
      kept.push(...lines.slice(index, end))
    }
    index = end
  }
  const text = kept.join('\n')
  const unusable = hasUnusable && !arriving ? null : undefined
  const suggestion =
    arriving && first?.suggestion === null ? undefined : first ? first.suggestion : unusable
  return {
    text: text === source ? answer : text.trimEnd(),
    suggestion,
    ...(isCut && suggestion === null ? { isCut } : {})
  }
}

export function withoutAtlasBlock(answer: string): string {
  return readAtlasBlock(answer).text
}
