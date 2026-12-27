import { BoundedMap } from '../../../shared/collections/bounded-map'
import { nativeChatAttachmentDisplay } from '../../../shared/native-chat/attachments/native-chat-text-attachment-references'

// What the person's own words say of the numbers. The AI may forget to say it, or say it wrong: where the
// words are clear they win, and where they are not the AI is believed.

/** `see`: the numbers of a build; `compare`: of one thing beside another; `swap`: whether to change
 *  something; `points`: which points to take. */
export type AskedForNumbers = 'see' | 'compare' | 'swap' | 'points'

/** Longer than this has a pasted item or build in the middle: only its ends are the person's. */
const MOST_LINES = 6

const NUMBER = 'numeros?|numbers?|dano|damage|dps|vida|life|mana|escudo|shield|resist\\w*'

/** Only in its own part of the sentence: "I did not get it, show me the numbers" asks for them. */
const REFUSES =
  /\b(?:sem|nao|n|nem|not|without|don'?t|esquec\w+|chega|par[ae]\s+de|stop)\b(?:(?!\b(?:so|mas|just|only|but)\b)[^.,;:!?\n]){0,25}\b(?:numeros?|tabela|quadro|numbers?|table)\b|\bno\s+(?:more\s+)?(?:numbers?|tables?)\b/
const SEE = new RegExp(
  [
    String.raw`\b(?:os|nos|meus|ver|mostr\w+|quero|so|the|my|show|want|give|just|only)\s+(?:me\s+)?(?:os\s+|the\s+|my\s+)?(?:numeros|numbers)\b`,
    String.raw`^\s*(?:numeros|numbers)\b`,
    String.raw`\b(?:ver|mostr\w+|see|show)\s+(?:me\s+)?(?:o\s+|a\s+|as\s+)?(?:meu|minhas?|my)\s+(?:${NUMBER})\b`,
    String.raw`\b(?:qual|quais|what'?s?)\s+(?:(?:e|eh|sao|is|are|o|a|os|as|meu|minha|meus|minhas|the|my)\s+)*(?:${NUMBER})\b`
  ].join('|')
)
/** Whatever else the sentence has, this is about numbers. */
const HOW_MUCH =
  /\b(?:(?:quant[oa]s?|qu?a?n?to)\b(?!\s+pontos?)[^.!?\n]{0,40}\b(?:dano|dps|vida|mana|escudo|resist\w*|mud\w+|ganh\w+|perd\w+|perc\w+|aument\w+|melhor\w*|sobe|cai|(?:a|de)\s+(?:mais|menos))|compar[ae]|tabela|quadro|table|how\s+(?:much|many\s+dps))\b/
const COMPARE =
  /\b(?:(?:compar|comapr)\w+|dif\w{0,3}r\w{0,2}n[cs]\w+|antes e depois|before and after|versus|vs)\b/
const SWAP =
  /\b(?:vale\s+a\s+pena|troc\w+|troqu\w+|substitu\w+|worth\s+it|is\s+\w+(?:\s+\w+)?\s+worth|swap\w*|replac\w+)\b/
const WHICH = /\b(?:que|q|quais|qa\w?is|qual|a?onde|ordem|which|wh?ich|what|where|order|how|como)\b/
const POINTS =
  /\b(?:pont(?:os?|so)|points?|pionts?|nodes?|passiv\w+|notav\w+|notables?|ascend\w+|arvore|tree)\b/
const TAKE =
  /\b(?:peg\w+|coloc\w+|ponh\w+|gast\w+|bot\w+|ordem|proxim\w+|faco|mais|melhor\w*|tak\w+|get|spend|put|allocate|order|next|most|best|worth)\b/

export function numbersAskedIn(words: string): AskedForNumbers | null {
  const lines = nativeChatAttachmentDisplay(words)
    .text.normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('’', "'")
    .toLowerCase()
    .trim()
    .split('\n')
  const own = (lines.length > MOST_LINES ? [lines[0], lines.at(-1)] : lines).join('\n')
  const isOfPoints = WHICH.test(own) && POINTS.test(own) && TAKE.test(own)
  if (REFUSES.test(own)) {
    return isOfPoints ? 'points' : null
  }
  return HOW_MUCH.test(own)
    ? 'compare'
    : SEE.test(own)
      ? 'see'
      : isOfPoints
        ? 'points'
        : COMPARE.test(own)
          ? 'compare'
          : SWAP.test(own)
            ? 'swap'
            : null
}

/** What the last message of each conversation asks. */
const asked = new BoundedMap<string, AskedForNumbers>({ maxEntries: 200 })

export function noteNumbersAsked(sessionId: string, words: string): void {
  const what = numbersAskedIn(words)
  if (what) {
    asked.set(sessionId, what)
  } else {
    asked.delete(sessionId)
  }
}

export const numbersAskedNow = (sessionId: string): AskedForNumbers | null =>
  asked.get(sessionId) ?? null
