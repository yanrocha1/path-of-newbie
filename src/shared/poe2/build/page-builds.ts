import { cutAtWord } from '../cut-at-word'
import { resolvePobBuildLink } from './build-site-links'

/** What a page the person saved may weigh. */
export const MAX_PAGE_BYTES = 12 * 1024 * 1024
/** More than this is a list of builds, not a guide. */
const MOST_BUILDS = 12
const MOST_NAME = 60
/** How far back a build's own title is looked for. */
const TITLE_REACH = 20_000

/** A build a page mentions: its link or its code, and what the page calls it. */
export type PageBuild = { readonly name: string; readonly source: string }

// Path of Building's code is a deflated file in base64, so it always begins like this.
const CODE = /(?<![\w+/=-])e[JNF][\w+/-]{300,}={0,2}/g
const LINK = /https:(?:\/\/|\\\/\\\/)[\w.-]+(?:(?:\/|\\\/)[\w-]+){1,4}(?![\w-]|\\?\/\w|\.\w)/g
const TITLE = /<h[1-6][^>]{0,400}>([^]{0,400}?)<\/h[1-6]>/gi

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  nbsp: ' ',
  '#39': "'"
}

/** A site's words as one plain line: no tag, no mark that turns the text around. */
export function plainText(html: string): string {
  const line = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#39|\w{2,5});/g, (whole, name: string) => ENTITIES[name] ?? whole)
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
  return cutAtWord(line, MOST_NAME)
}

/** The words of the link itself, or the title the build is under. */
function nameAt(page: string, at: number, end: number): string {
  const label = /^[^<>]{0,400}>([^]{1,400}?)<\/a>/i.exec(page.slice(end, end + 900))?.[1]
  const said = label ? plainText(label) : ''
  if (said.length > 1 && !/^https?:|\.(?:in|gg|com|co|tw|codes)\//i.test(said)) {
    return said
  }
  const before = page.slice(Math.max(0, at - TITLE_REACH), at)
  return plainText([...before.matchAll(TITLE)].at(-1)?.[1] ?? '')
}

/** The address when Path of Building opens it too. */
function acceptedLink(written: string): string | null {
  try {
    return resolvePobBuildLink(written.replaceAll('\\/', '/')).displayUrl
  } catch {
    return null
  }
}

/** The builds written in a page the person saved, in its order. It is read as plain text: nothing
 *  of it runs, and nothing it points to is fetched. */
export function buildsInPage(page: string): readonly PageBuild[] {
  const found = new Map<string, PageBuild & { at: number }>()
  const add = (source: string, at: number, end: number): void => {
    const before = found.get(source)
    // The same one may come first without its name, in the page's own data.
    if (!before || !before.name) {
      found.set(source, { source, name: nameAt(page, at, end), at: before?.at ?? at })
    }
  }
  for (const match of page.matchAll(LINK)) {
    const link = acceptedLink(match[0])
    if (link) {
      add(link, match.index, match.index + match[0].length)
    }
  }
  for (const match of page.matchAll(CODE)) {
    add(match[0], match.index, match.index + match[0].length)
  }
  return [...found.values()]
    .sort((one, other) => one.at - other.at)
    .slice(0, MOST_BUILDS)
    .map(({ name, source }) => ({ name, source }))
}
