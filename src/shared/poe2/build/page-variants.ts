import { plainText } from './page-builds'
import { notHereYet } from './parts-layout'
import { isPhaseName } from './phase-names'

/** More than this is a list of something else. */
const MOST_VARIANTS = 20
/** Characters of a large page read in search of the lists, all of them together. */
const MOST_READ = 24_000_000
const LIST = /"variants":\s*\[/g
/** Where a page says its own address: a link of any other page does not count. */
const OWN_ADDRESS = [
  /<link\b[^>]{0,300}\brel="canonical"[^>]{0,300}\bhref="([^"]{1,300})"/i,
  /<meta\b[^>]{0,300}\bproperty="og:url"[^>]{0,300}\bcontent="([^"]{1,300})"/i,
  /<!-- saved from url=\(\d{1,6}\)(https:\/\/\S{1,300})/i
]

/** The names of the objects of a list that begins at `from`. None when it does not end before `to`. */
function namesIn(text: string, from: number, to: number): { names: string[]; to: number } {
  const names: string[] = []
  const end = Math.min(text.length, to)
  let depth = 0
  /** The text just read is `"name"`, and the one that comes is what it says. */
  let isNamed = false
  for (let at = from; at < end; at += 1) {
    const letter = text[at]!
    if (letter === '"') {
      const begins = at + 1
      do {
        at = text.indexOf('"', at + 1)
      } while (at !== -1 && text[at - 1] === '\\')
      if (at === -1 || at >= end) {
        return { names: [], to: end }
      }
      const said = text.slice(begins, at)
      if (isNamed && depth === 1) {
        names.push(plainText(said))
      }
      isNamed = depth === 1 && said === 'name' && text[at + 1] === ':'
    } else if (letter === '{' || letter === '[') {
      depth += 1
      isNamed = false
    } else if (letter === '}' || letter === ']') {
      depth -= 1
      if (depth < 0) {
        return { names: names.filter(Boolean), to: at }
      }
    } else if (letter !== ':' && letter !== ' ') {
      isNamed = false
    }
  }
  return { names: [], to: end }
}

const once = (names: readonly string[]): readonly string[] => [
  ...new Map(names.map((name) => [name.toLowerCase(), name])).values()
]
const keyOf = (names: readonly string[]): string =>
  JSON.stringify(names.map((name) => name.toLowerCase()).toSorted())
const eachOnce = (lists: readonly (readonly string[])[]): (readonly string[])[] => [
  ...new Map(lists.map((names) => [keyOf(names), names])).values()
]

/** The lists of variants in the data of the page, which may be of any planner it mentions. */
function listsInData(page: string): readonly (readonly string[])[] {
  // The data of a page may be a text inside another, with a mark before each quote.
  const plain = page.replace(/\\{1,9}"/g, '"')
  const lists: (readonly string[])[] = []
  let left = MOST_READ
  for (const { index, 0: opening } of plain.matchAll(LIST)) {
    const from = index + opening.length
    const list = namesIn(plain, from, Math.min(plain.length, from + left))
    left -= list.to - from
    if (left <= 0) {
      break
    }
    const names = once(list.names)
    if (names.length > 1 && names.length <= MOST_VARIANTS) {
      lists.push(names)
    }
  }
  return eachOnce(lists)
}

/** One quote may hold a `>`, as the styles of the site do. */
const TAG = /<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'"<>])*)>/gi
const IS_RADIO = /\srole\s*=\s*["']?radio(?=["'\s]|$)/i
const IS_GROUP = /\srole\s*=\s*["']?radiogroup(?=["'\s]|$)/i
const LABEL = /\saria-label\s*=\s*"([^"]{1,200})"/i
const NOT_SHOWN: ReadonlySet<string> = new Set(['script', 'style', 'svg', 'template'])
const NO_END: ReadonlySet<string> = new Set(['br', 'hr', 'img', 'input', 'link', 'meta', 'path'])
/** The switch between two sets of weapons, and other buttons with no name of a phase. */
const NO_PHASE = /^(?:all|none|weapons?|sets?|swap|main|[ivx]{1,4}|\d{1,2})?$/i
const isPhase = (name: string): boolean =>
  name === '' || name.split(/[\s:#-]+/).some((word) => !NO_PHASE.test(word))
const shown = (html: string): string => plainText(html.replace(/<!--[^>]*>/g, ''))

/** The buttons a person sees, by the group they are in: only one of each group can be pressed. */
function buttonGroups(page: string): readonly (readonly string[])[] {
  const groups: string[][] = []
  let isApart = true
  let inside: { tag: string; depth: number; said: string; label: string } | null = null
  let hidden: { tag: string; depth: number } | null = null
  let before = 0
  for (const { index, 0: whole, 1: closes, 2: written = '', 3: more = '' } of page.matchAll(TAG)) {
    const tag = written.toLowerCase()
    const text = page.slice(before, index)
    before = index + whole.length
    const step = closes ? -1 : more.endsWith('/') || NO_END.has(tag) ? 0 : 1
    if (hidden) {
      hidden.depth += hidden.tag === tag ? step : 0
      hidden = hidden.depth > 0 ? hidden : null
      continue
    }
    if (inside) {
      inside.said += ` ${text}`
      inside.depth += inside.tag === tag ? step : 0
      if (inside.depth === 0) {
        groups.at(-1)!.push(shown(inside.said) || shown(inside.label))
        inside = null
      }
    } else if (!isApart && shown(text) !== '') {
      isApart = true
    }
    if (step === 1 && NOT_SHOWN.has(tag)) {
      hidden = { tag, depth: 1 }
    } else if (!inside && step === 1 && IS_RADIO.test(more)) {
      if (isApart) {
        groups.push([])
        isApart = false
      }
      inside = { tag, depth: 1, said: '', label: LABEL.exec(more)?.[1] ?? '' }
    } else if (!inside && IS_GROUP.test(more)) {
      isApart = true
    }
  }
  return groups.filter((names) => names.length > 1 && names.some(isPhase))
}

/** What a saved page of a guide says of its phases. `unread`: it has them, and which ones is not sure.
 *  `cut`: the file ends before the page does, so whatever it lists may lack the rest. */
export type PagePhases =
  | { readonly guide: string; readonly is: 'list'; readonly names: readonly string[] }
  | { readonly guide: string; readonly is: 'none' | 'unread' | 'cut' }

/** Every browser ends a page it saved with these two; an extension may write a note after them. */
const WHOLE = /<\/body\s*>\s*(?:<!--[^>]*>\s*)*<\/html\s*>\s*(?:<!--[^>]*>\s*)*$/i
const LONGEST_ENDING = 4_000

type Came = Parameters<typeof notHereYet>[1]
/** Buttons of anything may be there, as Dark and Light: those of the phases have names of phases, or the
 *  names of files that came. One alone may be by chance. */
const areOfPhases = (names: readonly string[], came: Came): boolean =>
  names.filter(isPhaseName).length * 2 >= names.length ||
  names.length - notHereYet(names, came).missing.length > 1

/** What a saved page of Maxroll lists: the phases its guide has, by name alone. The points and the
 *  pieces are never in it. The buttons the person sees say it; the data of the page has lists of other
 *  planners too, so it only tells which buttons are the phases. Null for a page of any other site. */
export function phasesInPage(page: string, came: Came = []): PagePhases | null {
  const address = OWN_ADDRESS.flatMap((found) => found.exec(page)?.[1] ?? []).find((one) =>
    /^https:\/\/(?:www\.)?maxroll\.gg\/poe2\//.test(one)
  )
  if (!address) {
    return null
  }
  const guide = address.replace(/[?#].*$/, '')
  if (!WHOLE.test(page.slice(-LONGEST_ENDING))) {
    return { guide, is: 'cut' }
  }
  const groups = buttonGroups(page)
  const read = eachOnce(
    groups.flatMap((names) => (names.every(Boolean) ? [once(names)] : []))
  ).filter((names) => names.length > 1 && names.length <= MOST_VARIANTS && areOfPhases(names, came))
  const inData = listsInData(page)
  // A group with a name that was not read may be the one.
  const isWhole = groups.every((names) => names.every(Boolean))
  if (read.length === 1 && isWhole) {
    return { guide, is: 'list', names: read[0]! }
  }
  const known = read.filter((names) => inData.some((list) => keyOf(list) === keyOf(names)))
  return known.length === 1
    ? { guide, is: 'list', names: known[0]! }
    : { guide, is: !isWhole || read.length + inData.length > 0 ? 'unread' : 'none' }
}
