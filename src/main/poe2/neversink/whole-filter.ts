import { versionIn } from './versions'

/** From the softest to the strictest. */
export const PLACES = [0, 1, 2, 3, 4, 5, 6] as const
const LEVELS = [
  'SOFT',
  'REGULAR',
  'SEMI-STRICT',
  'STRICT',
  'VERY-STRICT',
  'UBER-STRICT',
  'UBER-PLUS-STRICT'
]
const IN_NAME = /(?:^|\D)(\d)-([A-Z]+(?:-[A-Z]+)*)(?:\.filter)?$/i

/** The level of a filter by the end of its name: "Some filter 2 - 3-STRICT.filter". */
export function placeInName(name: string): { place: number; level: string } | null {
  const [, number, word = ''] = IN_NAME.exec(name) ?? []
  const place = PLACES.find((one) => String(one) === number)
  return place === undefined ? null : { place, level: `${place}-${word.toUpperCase()}` }
}

/** What a filter says of itself is in its first lines. */
const headOf = (text: string): string => text.slice(0, 8_000)

/** NeverSink's own, or one made from it: whose version it is and how strict. Null for anybody else's. */
export function neverSinkIn(
  text: string,
  name = ''
): { readonly version: string | null; readonly place: number | null } | null {
  const head = headOf(text)
  if (!/^#.*\bNeverSink/im.test(head)) {
    return null
  }
  const said = /^#\s*VERSION:?\s*([\w.]+)/im.exec(head)?.[1] ?? ''
  const [, number, word = ''] =
    /^#\s*TYPE:?\s*(?:(\d)\s*-\s*)?([A-Z]+(?:[- ][A-Z]+)*)/im.exec(head) ?? []
  const byWord = LEVELS.indexOf(word.toUpperCase().replaceAll(' ', '-'))
  const byNumber = PLACES.find((one) => String(one) === number)
  return {
    version: versionIn(said),
    place: byNumber ?? (byWord === -1 ? (placeInName(name)?.place ?? null) : byWord)
  }
}

const FEWEST_BLOCKS = 30
/** Nothing else begins a line at the margin of a filter. */
const AT_MARGIN = /^(?:Show|Hide|Minimal)\b|^\s|^#|^$/
const INSIDE = /^\s+[A-Z][A-Za-z]+(?:\s|$)|^\s*#|^\s*$/

/** Whether this is a whole filter of NeverSink's of that level, in the form the app knows how to go
 *  under. A new word inside a block is the game's business; a new kind of block is not to be trusted. */
export function isWholeFilter(text: string, place: number): boolean {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const said = neverSinkIn(text)
  const blocks = lines.filter((line) => /^(?:Show|Hide|Minimal)\b/.test(line)).length
  return (
    blocks >= FEWEST_BLOCKS &&
    // The sum and the name already say which it is; the file may only not say another.
    said !== null &&
    (said.place ?? place) === place &&
    !/[\0\uFFFD]/.test(text) &&
    lines.every(
      (line) => AT_MARGIN.test(line) && (/^(?:Show|Hide|Minimal)\b/.test(line) || INSIDE.test(line))
    ) &&
    // Half a line of a block, or parts from other files, which nobody here looked at.
    !/^\s*Import\b/m.test(text) &&
    lines.every((line) => (line.replace(/#.*$/, '').split('"').length - 1) % 2 === 0)
  )
}

/** The licence that lets the app take it. */
export const isFree = (licence: string): boolean =>
  /Permission is hereby granted, free of charge/i.test(licence.replace(/\s+/g, ' '))
