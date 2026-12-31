import { plainText } from './page-builds'

/** More than this is no list of phases. */
const MOST_VARIANTS = 20
/** How much is looked over in all: the site may write whole builds in a list, and many lists. */
const MOST_READ = 24_000_000
const LIST = /"variants":\s*\[/g
const NAME = /"(?:name|title|label)":\s*"([^"]{1,200})"/y
const OWN_ADDRESS = [
  /<!-- saved from url=\(\d+\)(https:[^\s>]{1,300})/i,
  /<link(?=[^>]{0,400}\brel=["']?canonical\b)[^>]{0,400}\bhref=["']?(https:[^"'\s>]{1,300})/i,
  /<meta(?=[^>]{0,400}\bproperty=["']?og:url\b)[^>]{0,400}\bcontent=["']?(https:[^"'\s>]{1,300})/i
]

/** The names of the things right inside a list that begins at `from`, and not of what is in them, and
 *  where it was read to. */
function namesIn(
  page: string,
  from: number,
  end: number
): { readonly names: readonly string[]; readonly to: number } {
  const names: string[] = []
  let depth = 0
  let isNamed = false
  for (let at = from; at < end; at += 1) {
    const letter = page[at]
    if (letter === '"') {
      if (depth === 1 && !isNamed) {
        NAME.lastIndex = at
        const name = plainText(NAME.exec(page)?.[1] ?? '')
        if (name) {
          names.push(name)
          isNamed = true
        }
      }
      // Whatever a text has inside opens and closes nothing.
      const closes = page.indexOf('"', at + 1)
      if (closes === -1) {
        break
      }
      at = closes
    } else if (letter === '{' || letter === '[') {
      depth += 1
    } else if (letter === '}' || letter === ']') {
      depth -= 1
      if (depth < 0) {
        return { names, to: at }
      }
      isNamed = depth === 0 ? false : isNamed
    }
  }
  return { names: [], to: end }
}

/** What a saved page of Maxroll lists: the phases its guide has, by name alone. The points and the
 *  pieces are never in it. Null for a page of any other site, or one with no such list. */
export function variantsInPage(
  page: string
): { readonly guide: string; readonly names: readonly string[] } | null {
  const guide = OWN_ADDRESS.flatMap((found) => found.exec(page)?.[1] ?? []).find((address) =>
    /^https:\/\/(?:www\.)?maxroll\.gg\/poe2\//.test(address)
  )
  if (!guide) {
    return null
  }
  // The data of a page may be a text inside another, with a mark before each quote.
  const plain = page.replace(/\\{1,9}"/g, '"')
  let names: readonly string[] = []
  let left = MOST_READ
  for (const { index, 0: opening } of plain.matchAll(LIST)) {
    const from = index + opening.length
    const list = namesIn(plain, from, Math.min(plain.length, from + left))
    left -= list.to - from
    if (left <= 0) {
      break
    }
    const own = new Map(list.names.map((name) => [name.toLowerCase(), name]))
    if (own.size > names.length && own.size <= MOST_VARIANTS) {
      names = [...own.values()]
    }
  }
  return names.length > 1 ? { guide: guide.replace(/[?#].*$/, ''), names } : null
}
