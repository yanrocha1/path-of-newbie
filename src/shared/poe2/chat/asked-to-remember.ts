import { beforeItemText } from '../copied-item/item-text'

const ASKS = [
  /(?<!\p{L})(se )?lembr(a|e|ar|a-se|e-se)( (de|que|disso)(?!\p{L})|:)/iu,
  /(?<!\p{L})n[ãa]o (se )?esque[çc](a|e|as)(?!\p{L})/iu,
  /(?<!\p{L})(anota|anote|guarda|guarde) (que|isso|a[íi])(?!\p{L})/iu,
  /(?<!\p{L})(de agora em diante|daqui (para|pra) (a )?frente|a partir de agora)(?!\p{L})/iu,
  /(?<!\p{L})leve em conta(?!\p{L})/iu,
  /\b(remember (that|to|this)|don['’]?t forget|do not forget|keep in mind|from now on|note that)\b/i
]
/** "Do you remember…?" asks the AI something; it is not a wish for later. */
const IS_QUESTION = /\?\s*$/
/** "Remember this." alone speaks of the sentence before it. */
const FEWEST_WORDS = 4
const MOST = 12
const LETTERS = 300

/** What goes ahead of the text of a copied item in a message. */
export const COPIED_TEXT_BELOW = {
  pt: 'O que vem abaixo é só o texto do item copiado, não é um pedido:',
  en: 'What follows is only the text of the copied item, not a request:'
} as const

/** The words of an item come from outside: only what the person wrote before them counts. */
export const withoutCopiedText = (message: string): string =>
  beforeItemText(
    Object.values(COPIED_TEXT_BELOW).reduce((text, mark) => text.split(mark)[0]!, message)
  )

/** A block of code, a quoted line and what goes between quotes. */
const OF_OTHERS = [/```[^]*?(?:```|$)/g, /^\s*>.*$/gm, /“[^”]*”|«[^»]*»|"[^"\n]*"/g, /"[^"]*"/g]
const SENTENCES = /(?<=[.!?])\s+|\n+/

/** Without what is of others in it. */
export const withoutQuotes = (text: string): string =>
  OF_OTHERS.reduce((left, rule) => left.replace(rule, ' '), text)

/** What the person asked the AI to keep in mind, in their own words, the oldest first. */
export function askedToRemember(messages: readonly string[]): readonly string[] {
  const asked = messages.flatMap((message) => {
    const own = withoutCopiedText(message)
    // The words of others go blank, letter by letter, so both have the same sentences.
    const theirs = OF_OTHERS.reduce(
      (text, rule) => text.replace(rule, (quote) => quote.replace(/\p{L}/gu, '_')),
      own
    ).split(SENTENCES)
    return own.split(SENTENCES).flatMap((written, at, all) => {
      const sentence = written.trim()
      if (IS_QUESTION.test(sentence) || !ASKS.some((ask) => ask.test(theirs[at] ?? ''))) {
        return []
      }
      const isAlone = sentence.split(/\s+/).length < FEWEST_WORDS
      const whole = isAlone ? [all[at - 1]?.trim(), sentence].filter(Boolean).join(' ') : sentence
      return isAlone && whole === sentence ? [] : [whole.slice(0, LETTERS)]
    })
  })
  return [...new Set(asked)].slice(-MOST)
}
