import { markOf } from './note-words'
import { ownText } from './own-text'

/** The next message the app suggested and the person took: they sent it, but the words are not theirs, so
 *  the notebook learns nothing from it. Only its mark is kept, and changing a word makes it theirs. */
export function suggestedMark(text: string): string | null {
  const own = ownText(text)
  return own ? markOf(own) : null
}

export function isSuggested(marks: readonly string[], text: string): boolean {
  const mark = suggestedMark(text)
  return mark !== null && marks.includes(mark)
}
