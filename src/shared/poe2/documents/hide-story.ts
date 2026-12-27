import { markCampaignNames } from '../leveling/spoiler-names'
import { headKind } from './document-names'
import { visible } from './document-words'
import { readField } from './line-reader'
import { HEAD } from './read-document'

/** A link, a name between braces or an address: a sign inside would break it, so it is hidden whole. */
const WHOLE = /(\[[^[\]]{1,200}\]\([^()]{1,2000}\)|\{[^{}]*\}|https?:\/\/[^\s|]+)/g

function tellsStory(text: string): boolean {
  let tells = false
  markCampaignNames(text, (name) => {
    tells = true
    return name
  })
  return tells
}

/** In an address the words of a name are joined by other signs. */
const spaced = (text: string): string => text.replaceAll('%27', "'").replace(/%20|[_+/-]/g, ' ')

const marked = (text: string): string =>
  text
    .split(WHOLE)
    .map((part, at) =>
      at % 2 === 0
        ? markCampaignNames(part, (name) => `||${name}||`)
        : tellsStory(part) || tellsStory(spaced(part))
          ? `||${part}||`
          : part
    )
    .join('')

/** Puts the sign of a spoiler around the names of the story the AI left in sight. It is kept like this
 *  whatever the person chose, so that turning the rule on hides them in what was written before. */
export function hideStory(text: string): string {
  // As the reader does: one left open hides up to the next piece, and only where lines go on.
  let hidden = false
  let kind: ReturnType<typeof headKind> = 'page'
  return text
    .split('\n')
    .map((written) => {
      const line = visible(written)
      const head = HEAD.exec(line.trim())
      if (head) {
        hidden = false
        kind = headKind(head[1]!)
      }
      const isAlone =
        head !== null ||
        kind === 'page' ||
        kind === 'sources' ||
        (kind === 'compare' && readField(line.trim())?.field === 'columns')
      const parts = line.split('||')
      const wasHidden = hidden && !isAlone
      if (!isAlone) {
        hidden = wasHidden !== (parts.length % 2 === 0)
      }
      return parts
        .map((part, at) => ((at % 2 === 0) === wasHidden ? part : marked(part)))
        .join('||')
    })
    .join('\n')
}
