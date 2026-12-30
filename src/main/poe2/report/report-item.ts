/** What a seller writes in an item, in the languages the game has. */
const NOTE =
  /^\s*(?:note|nota|hinweis|notiz|remarque|примечание|заметка|메모|備註|备注|メモ|หมายเหตุ)\s*[:：]/i
const PRICE = /~(?:b\/o|c\/o|price|skip|gb\/o)\b/i
/** The sites that show an item for sale add who sells it and where. */
const SELLER =
  /^\s*(?:account|seller|listed(?:\s+by)?|sold\s+by|ign|character|whisper|conta|vendedor|an[uú]ncio|anunciado(?:\s+por)?|vendido\s+por|personagem|cuenta|vendedora?)\s*[:：]/i
const LINK = /https?:|www\.|(?:^|\s)(?:[\w-]+\.)+(?:com|net|org|gg|io|br|tv|app|me)(?:[/\s?#]|$)/i
/** A message to someone in the game. */
const TO_SOMEONE = /^\s*@/

const RULE = /^-{8}$/

/** The item as it is, without a word of whoever sells it. */
export function itemForReport(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => ![NOTE, PRICE, SELLER, LINK, TO_SOMEONE].some((found) => found.test(line)))
  return lines
    .filter(
      (line, at) => !(RULE.test(line) && (at === lines.length - 1 || RULE.test(lines[at + 1]!)))
    )
    .join('\n')
    .replace(/(?:\n-{8}|\s)+$/, '')
}
