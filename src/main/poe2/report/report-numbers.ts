/** The area codes in use in Brazil. */
const AREA = String.raw`(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])`
/** The dash of the keyboard and the longer ones a phone or a site puts in its place. */
const DASHES = String.raw`\u2010-\u2015\u2212-`
const DASH = `[${DASHES}]`
/** Never the middle of a longer number, of a word or of a mod such as +55 to maximum Life. */
const START = String.raw`(?<![\p{L}\p{N}_#%]|\d[.,/${DASHES}])`
const END = String.raw`(?![\p{L}\p{N}_%]|[.,/${DASHES}]\d)`
const BETWEEN = String.raw`[ .\u00a0${DASHES}]?`
const APART = String.raw`[ .()/\u00a0${DASHES}]{0,2}`
const WORD_START = String.raw`(?<![\p{L}\p{N}])`
const WORD_END = String.raw`(?![\p{L}\p{N}])`

/** `CPF: 123 456`, `meu zap é 1234 5678`: said to be personal, so its shape does not matter. */
const LABELLED = new RegExp(
  String.raw`${WORD_START}((?:cpf|cnpj|rg|telefone|tel|fone|celular|cel|whats(?:app)?|wpp|zap|phone|mobile|cart[aã]o|(?:credit|debit)[ \t]card)(?:[ \t:=.]+(?:é|eh|e|is|meu|my|n[ºo°]|n[uú]mero|number|de[ \t]cr[eé]dito|de[ \t]d[eé]bito)${WORD_END}){0,3}[ \t:=.]*)\+?\(?\d(?:${APART}\d){6,18}(?!\d)`,
  'giu'
)

/** Eight digits or more, begun as a phone begins: without the area only the words around tell. */
const SOME_PHONE = String.raw`(?:\+?\(?\d(?:${APART}\d){9,14}|9(?:${APART}\d){8}|[2-9](?:${APART}\d){7})(?!${APART}\d)`
const REACH_ME = String.raw`me[ \t]+(?:lig(?:a|ue|ar|uem|am)|cham(?:a|e|ar|em|am)|adicion(?:a|e|ar)|mand(?:a|e|ar)(?:[ \t]+(?:uma?[ \t]+)?(?:mensagem|msg|zap|whats))?)|lig(?:a|ue|ar)[ \t]+(?:pra|para)[ \t]+mim|(?:meu|my)[ \t]+(?:n[uú]mero|contato|number|contact)|(?:call|text|phone|ring)[ \t]+me`
const REACH_ME_AT = new RegExp(
  String.raw`${WORD_START}((?:${REACH_ME})(?:[ \t:,]+(?:n[oa]|nesse|neste|em|pelo|por|favor|o|é|eh|is|at|on|meu|my|n[uú]mero|number|telefone|celular|whats(?:app)?|zap|agora|depois|aqui|a[ií]|please|now)${WORD_END}){0,5}[ \t:,]*)${SOME_PHONE}`,
  'giu'
)
const IT_IS_MY_PHONE = new RegExp(
  String.raw`${START}${SOME_PHONE}(?=[ \t,.(:${DASHES}]{0,3}(?:(?:é|eh|is)[ \t]+(?:o[ \t]+)?(?:meu|my)[ \t]+(?:n[uú]mero|number|contato|telefone|celular|fone|whats(?:app)?|zap|phone)|${REACH_ME}|whats(?:app)?|zap)${WORD_END})`,
  'giu'
)

const CPF_WRITTEN = new RegExp(
  String.raw`${START}\d{3}\.\d{3}\.\d{3} ?[/${DASHES}] ?\d{2}${END}`,
  'gu'
)
const CPF_LIKE = new RegExp(
  String.raw`${START}\d{3}${BETWEEN}\d{3}${BETWEEN}\d{3}${BETWEEN}\d{2}${END}`,
  'gu'
)
/** Also the new ones, with letters. */
const CNPJ_WRITTEN = new RegExp(
  String.raw`${START}(?:\d{2}[. ]?\d{3}[. ]?\d{3}|[A-Z\d]{2}\.[A-Z\d]{3}\.[A-Z\d]{3}) ?/ ?[A-Z\d]{4} ?${DASH}? ?\d{2}${END}`,
  'gu'
)
/** Every company's first address is 0001, so another long number seldom looks like one. */
const CNPJ_LIKE = new RegExp(
  String.raw`${START}\d{2}${BETWEEN}\d{3}${BETWEEN}\d{3}${BETWEEN}00\d{2}${BETWEEN}\d{2}${END}`,
  'gu'
)
const CARD_GAP = String.raw`((?:[ \u00a0]{0,2}|[.${DASHES}]))`
/** The lengths, beginnings and groups that cards have. */
const CARD_LIKE = new RegExp(
  String.raw`${START}(?:(?:4\d{3}|5[0-8]\d{2}|2[2-7]\d{2}|6\d{3})(?:${CARD_GAP}\d{4})(?:\1\d{4}){2}(?:\1\d{3})?|3[47]\d{2}${CARD_GAP}\d{6}\2\d{5}|3[068]\d{2}${CARD_GAP}\d{6}\3\d{4})${END}`,
  'gu'
)

/** With the country, the area in brackets or the dash before the last four. */
const PHONE_WRITTEN = [
  String.raw`(?<![\p{L}\p{N}_])(?:\+|00) ?55${BETWEEN}\(?0?${AREA}\)?${BETWEEN}(?:9[ .]?)?\d{4}${BETWEEN}\d{4}`,
  String.raw`(?<![\p{L}\p{N}_])(?:55 ?)?\(0?${AREA}\) ?(?:9[ .]?\d{4}|[2-5]\d{3})${BETWEEN}\d{4}`,
  String.raw`${START}(?:55${BETWEEN})?0?${AREA}${BETWEEN}(?:9[ .]?\d{4}|[2-5]\d{3})${DASH}\d{4}`,
  String.raw`${START}(?:55 ?)?0?${AREA} ?/ ?(?:9[ .]?\d{4}|[2-5]\d{3})${DASH}\d{4}`,
  // The game groups by three, never by four.
  String.raw`${START}(?:55\.)?0?${AREA}\.(?:9\.?\d{4}|[2-5]\d{3})\.\d{4}`,
  // Five digits and then four go down, so this is no range of damage.
  String.raw`${START}9\d{4}${DASH}\d{4}`
].map((shape) => new RegExp(`${shape}${END}`, 'gu'))
const PHONE_LIKE = [
  String.raw`${START}(?:55 ?)?0?${AREA} ?9(?:\d{4} \d{4}|\d{8})`,
  String.raw`${START}(?:55 ?)?0?${AREA} ?/ ?9(?: ?\d{4} \d{4}|\d{8})`,
  // A dash with a space on each side may also join two sentences or take one number from another.
  String.raw`${START}(?:(?:55 )?0?${AREA} (?:9 ?\d{4}|[2-5]\d{3})|9\d{4}) ${DASH} \d{4}`,
  // Another country's. Life written with dots is no phone.
  String.raw`(?<![\p{L}\p{N}_])\+(?!55|\d{1,3}(?:\.\d{3})+(?!\d))[1-9]\d{0,2}(?:${APART}\d){8,12}`
].map((shape) => new RegExp(`${shape}${END}`, 'gu'))
/** Plain numbers in a row, `11 3456 7890` or `11 9 8765 4321`: never when more of them go on, as in
 *  a list of values. */
const PHONE_IN_PIECES = new RegExp(
  String.raw`${START}(?<!\d[ \t,;|]{1,3})(?:0?${AREA} [2-5]\d{3}|(?:55 )?0?${AREA} 9 \d{4}) \d{4}${END}(?![ \t,;|]{1,3}\d)`,
  'gu'
)

/** Beside one of these, a number without marks of its own is the game's. */
const OF_THE_GAME =
  'dano|damage|dps|hit|vida|life|mana|escudo|shield|armadura|armou?r|evas[aã]o|evasion|xp|exp|experi[eê]ncia|experience|gold|ouro|pre[cç]o|price|custa|cost|orbs?|exalted|exalts?|divines?|chaos|mil|milh[oõ]es|million'
const GAME_BEFORE = new RegExp(
  String.raw`${WORD_START}(?:${OF_THE_GAME})[ \t:=]*(?:(?:de|do|da|é|of|is|total|foi|por|for)[ \t:=]+){0,2}$`,
  'iu'
)
const GAME_AFTER = new RegExp(
  String.raw`^[ \t]*(?:(?:de|of|em|in)[ \t]+)?(?:${OF_THE_GAME})${WORD_END}`,
  'iu'
)
const GAME_IN_THE_LINE = new RegExp(
  String.raw`${WORD_START}(?:${OF_THE_GAME}|n[ií]ve(?:l|is)|levels?|lvl|resist\p{L}*|for[cç]a|destreza|intelig[eê]ncia|strength|dexterity|intelligence|spirit|esp[ií]rito|valores|values|numbers?)${WORD_END}`,
  'iu'
)

const digitsOf = (text: string): number[] => [...text.replace(/\D/g, '')].map(Number)

/** The last two digits of a CPF come from the first nine. */
export function isCpf(text: string): boolean {
  const digits = digitsOf(text)
  if (digits.length !== 11 || digits.every((digit) => digit === digits[0])) {
    return false
  }
  return [9, 10].every((length) => {
    const sum = digits
      .slice(0, length)
      .reduce((total, digit, at) => total + digit * (length + 1 - at), 0)
    return ((sum * 10) % 11) % 10 === digits[length]
  })
}

/** The last two digits of a CNPJ come from the first twelve. */
export function isCnpj(text: string): boolean {
  const digits = digitsOf(text)
  return (
    digits.length === 14 &&
    [12, 13].every((length) => {
      const sum = digits
        .slice(0, length)
        .reduce((total, digit, at) => total + digit * (((length - 1 - at) % 8) + 2), 0)
      return (sum % 11 < 2 ? 0 : 11 - (sum % 11)) === digits[length]
    })
  )
}

/** The last digit of a card comes from the others. */
export function isCard(text: string): boolean {
  const sum = digitsOf(text)
    .toReversed()
    .reduce((total, digit, at) => {
      const counted = at % 2 === 1 ? digit * 2 : digit
      return total + (counted > 9 ? counted - 9 : counted)
    }, 0)
  return sum > 0 && sum % 10 === 0
}

function isOfTheGame(text: string, at: number, length: number): boolean {
  return (
    GAME_BEFORE.test(text.slice(Math.max(0, at - 40), at)) ||
    GAME_AFTER.test(text.slice(at + length, at + length + 30))
  )
}

/** For what looks most like a row of the game's own numbers. */
function isNearTheGame(text: string, at: number, length: number): boolean {
  const before =
    text
      .slice(Math.max(0, at - 40), at)
      .split('\n')
      .at(-1) ?? ''
  const after = text.slice(at + length, at + length + 40).split('\n')[0] ?? ''
  return GAME_IN_THE_LINE.test(before) || GAME_IN_THE_LINE.test(after)
}

/** What a Japanese or Chinese keyboard writes: the same signs, each in a wider letter. */
const withoutWideLetters = (text: string): string =>
  text
    .replace(/[\uff01-\uff5e]/gu, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0))
    .replaceAll('\u3000', ' ')

/** Cuts CPF, CNPJ, card and phone numbers as people write them in Brazil, and leaves the game's. */
export function cutPersonalNumbers(text: string, cut: string): string {
  const plain = withoutWideLetters(text)
  const clean = cutPlainNumbers(plain, cut)
  return clean === plain ? text : clean
}

function cutPlainNumbers(text: string, cut: string): string {
  const cutUnless =
    (kept: typeof isOfTheGame, isOne: (found: string) => boolean = () => true) =>
    (found: string, ...rest: unknown[]): string => {
      // After the groups of the shape come where it was found and the whole text.
      const [at, whole] = rest.slice(-2) as [number, string]
      return !isOne(found) || kept(whole, at, found.length) ? found : cut
    }
  const said = text
    .replace(LABELLED, (_found, label: string) => `${label}${cut}`)
    .replace(REACH_ME_AT, (found: string, words: string, at: number, whole: string) =>
      GAME_AFTER.test(whole.slice(at + found.length, at + found.length + 30))
        ? found
        : `${words}${cut}`
    )
    .replace(IT_IS_MY_PHONE, cutUnless(isOfTheGame))
  const written = [CPF_WRITTEN, CNPJ_WRITTEN, ...PHONE_WRITTEN].reduce(
    (clean, shape) => clean.replace(shape, cut),
    said
  )
  return PHONE_LIKE.reduce(
    (clean, shape) => clean.replace(shape, cutUnless(isOfTheGame)),
    written
      .replace(CPF_LIKE, cutUnless(isOfTheGame, isCpf))
      .replace(CNPJ_LIKE, cutUnless(isOfTheGame, isCnpj))
      .replace(CARD_LIKE, cutUnless(isNearTheGame, isCard))
  ).replace(PHONE_IN_PIECES, cutUnless(isNearTheGame))
}
