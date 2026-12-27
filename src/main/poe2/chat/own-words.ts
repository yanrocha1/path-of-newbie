import { nativeChatAttachmentDisplay } from '../../../shared/native-chat/attachments/native-chat-text-attachment-references'

/** Nobody types more than this to ask it; more was pasted, and may be somebody else's words. */
const MOST_LETTERS = 400
const MOST_LINES = 6

const NOT_THEIR_WORDS = [/```[^]*?(?:```|$)/g, /["“”«»][^"“”«»]*["“”«»]/g, /^\s*>.*$/gm]
/** What comes after these words is told, not asked. */
const TOLD_NOT_ASKED = /:(?=\s|$)[^]*$/

/** What the person typed, plain; null when it may be somebody else's. */
export function ownWords(words: string): string | null {
  const own = [...NOT_THEIR_WORDS, TOLD_NOT_ASKED]
    .reduce((left, rule) => left.replace(rule, ' '), nativeChatAttachmentDisplay(words).text)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    // The ending of a file is no end of a sentence.
    .replace(/\.(?=build\b)/g, '')
    .trim()
  return own.length <= MOST_LETTERS &&
    own.split('\n').length <= MOST_LINES &&
    !/https?:|www\./.test(own)
    ? own
    : null
}
