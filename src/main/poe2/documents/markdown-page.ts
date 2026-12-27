import { headKind } from '../../../shared/poe2/documents/document-names'

const HEADING = /^\s{0,3}#{1,6}\s+(\S.*)$/
const ITEM = /^\s*(?:[-*•+]|\d{1,3}[.)])\s+\S/

/** Its name, without the signs some close it with. Not by one expression: many spaces in a line would
 *  hold the whole app. */
function headingName(line: string): string | null {
  let name = HEADING.exec(line)?.[1]?.trimEnd() ?? ''
  while (name.endsWith('#')) {
    name = name.slice(0, -1)
  }
  return name.trimEnd() || null
}

/** A small AI that forgets our signs writes Markdown: the first heading is the name of the page, and
 *  each of the others begins a piece. Null when it does not look like one. */
export function markdownPage(text: string): string | null {
  const lines = text.split('\n')
  const first = lines.findIndex((line) => headingName(line) !== null)
  if (first === -1 || !lines.some((line) => ITEM.test(line))) {
    return null
  }
  return lines
    .slice(first)
    .map((line, at) => {
      const name = headingName(line)?.replaceAll('**', '') ?? null
      if (name === null) {
        return line
      }
      if (at === 0) {
        return `[pagina] ${name}`
      }
      return headKind(name) === 'sources' ? '[fontes]' : `[passos] ${name}`
    })
    .join('\n')
}
