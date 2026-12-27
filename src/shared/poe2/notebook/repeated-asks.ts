import { withoutCopiedText } from '../chat/asked-to-remember'
import { ASK_LETTERS, oneLine } from '../notebook'
import { hasSecret } from './note-rules'
import { compareLines, erasedMark, isErased, plainWords } from './note-words'
import { ownText } from './own-text'

const FEWEST_TIMES = 3
const FEWEST_WORDS = 3
const LONGEST = 160
const MOST_SHOWN = 3
/** Each one is compared with the others: more would hold the window. */
const MOST_READ = 600

export type RepeatedAsk = { readonly text: string; readonly times: number }

/** What the person asks again and again, counted on this PC. `messages`: the newest first. `known`: the
 *  requests already kept and the app's own ready questions. */
export function repeatedAsks(
  messages: readonly string[],
  known: readonly string[],
  refused: readonly string[]
): readonly RepeatedAsk[] {
  const groups: { text: string; times: number }[] = []
  for (const message of messages.slice(0, MOST_READ)) {
    const text = oneLine(ownText(message), ASK_LETTERS)
    if (
      // The app wrote the question that goes with a copied item.
      withoutCopiedText(message) !== message ||
      text.length > LONGEST ||
      plainWords(text).length < FEWEST_WORDS ||
      hasSecret(text) ||
      isErased(refused, text) ||
      known.some((one) => compareLines(one, text) === 'same')
    ) {
      continue
    }
    const group = groups.find((one) => compareLines(one.text, text) === 'same')
    if (group) {
      group.times += 1
    } else {
      groups.push({ text, times: 1 })
    }
  }
  return groups
    .filter(({ times }) => times >= FEWEST_TIMES)
    .toSorted((a, b) => b.times - a.times)
    .slice(0, MOST_SHOWN)
}

export const refusedAsk = erasedMark
