import { buildsInPage, MAX_PAGE_BYTES } from '../../../shared/poe2/build/page-builds'

const UNSEEN = ['script', 'style', 'noscript', 'svg', 'template', 'head']
const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  nbsp: ' ',
  '#39': "'"
}

/** Goes over the page once, however it was made: a tag nobody closed takes the rest away. */
function without(page: string, tag: string): string {
  const begins = new RegExp(`<${tag}(?=[\\s>/])`, 'gi')
  const ends = new RegExp(`</${tag}(?=[\\s>])`, 'gi')
  let kept = ''
  let at = 0
  for (let open = begins.exec(page); open; open = begins.exec(page)) {
    kept += page.slice(at, open.index)
    ends.lastIndex = open.index
    const close = ends.exec(page)
    if (!close) {
      return kept
    }
    at = close.index
    begins.lastIndex = at
  }
  return kept + page.slice(at)
}

/** The words of a saved page, as a person reads it. */
export function wordsOfPage(page: string): string {
  return UNSEEN.reduce(without, page.replaceAll('<!--', '<x '))
    .replace(/<\/?(?:p|div|br|li|tr|h[1-6]|section|article|table|ul|ol)\b[^<>]*>/gi, '\n')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/&(#39|\w{2,5});/g, (whole, name: string) => ENTITIES[name] ?? whole)
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim()
}

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

/** The page as the app keeps it: its builds and its words. What a site leaves in the page's own data,
 *  such as who was signed in, stays out. */
export function pageToKeep(page: string): string {
  const builds = page.length > MAX_PAGE_BYTES ? [] : buildsInPage(page)
  return [
    '<!doctype html><meta charset="utf-8">',
    ...builds.map(({ name, source }) =>
      source.startsWith('https:')
        ? `<p><a href="${source}">${escaped(name)}</a></p>`
        : `<h2>${escaped(name)}</h2><p>${source}</p>`
    ),
    ...wordsOfPage(page)
      .split('\n')
      .map((line) => `<p>${escaped(line)}</p>`)
  ].join('\n')
}
