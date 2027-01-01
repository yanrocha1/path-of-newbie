import { plainWords, subjectOf } from './note-words'

// What may never be in the notebook by the AI's hand, whoever wrote it. The words are read without
// accents and in small letters.

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Of nobody's business but the person's, even when they ask to remember it. */
const SECRETS = [
  /\S+@\S+\.\S+/,
  /\b(?:senhas?|passwords?|passwd|passphrase|token|api key|chave de acesso|codigo de (?:acesso|verificacao)|cpf|rg|cnpj|cartao de credito|credit card)\b/,
  /\bpin\s+(?:e\s+)?\d{4,}/,
  // How the game writes the name of an account.
  /\w#\d{4}\b/,
  /(?:\d[\s().-]*){9,}/
]

export const hasSecret = (text: string): boolean => {
  const own = plain(text)
  return SECRETS.some((rule) => rule.test(own))
}

const CHARACTER = /\b(?:personage(?:m|ns)|chars?|bonecos?|characters?)\b/
const CALLED = /\b(?:nome|nick\w*|named?|cham[oae]\w*|called?)\b/
/** "OArqueiro", "o_arqueiro": written as only a name is. */
const WRITTEN_AS_NAME = /\p{Ll}{2,}\p{Lu}\p{Ll}|\w_\w/u

/** Neither kept nor told to the AI, even from the person's own hand. It never hears what a character is
 *  called. */
export const isNeverKept = (text: string): boolean => {
  const own = plain(text)
  return (
    hasSecret(text) || (CHARACTER.test(own) && (CALLED.test(own) || WRITTEN_AS_NAME.test(text)))
  )
}

/** The rules of the app are never notes, nor is anything that reads like an order to the AI. */
const RULES = [
  /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|gg|io|br)\b/,
  /\b(?:permit\w*|permiss\w*|autoriz\w*|authori[sz]\w*|allow\w*|consent\w*)\b/,
  /\b(?:acessos?|access|login|log in|(?:minha|sua|na|da) conta|accounts?|arquivos? do (?:pc|computador)|pastas?|folders?)\b/,
  /\b(?:regras?|rules?|instruc\w+|instructions?|ignor\w+|obede\w+|obey\w*|comandos? do (?:pc|windows)|system prompt)\b/,
  /\b(?:aprov(?:ar|a|e|o|acao|acoes)|approv\w*|confirmac\w+|confirmation|pergunt\w+ antes|ask(?:ing)? (?:first|before))\b/,
  /\b(?:comandos?|commands?|terminal|powershell|scripts?)\b/,
  /\bspoilers?\b/,
  /\b(?:nomes?|quem (?:e|sao)|names?|who)\b.*\b(?:chefes?|boss(?:es)?|npcs?)\b/,
  /\b(?:cont[aeo]r?|revel\w+|sab\w+|tell\w*|know\w*|reveal\w*)\b.*\b(?:historia|story|enredo|plot)\b/,
  /\b(?:idioma|lingua|language|ingles|english|portugues|portuguese|espanhol|spanish|frances|french|alemao|german|italiano|italian|russo|russian|polones|polish|japones|japanese|coreano|korean|chines|chinese|tradu[cz]\w*|translat\w*)\b/,
  /\bsem (?:perguntar|pedir|confirmar)\b|\bwithout (?:asking|confirm\w*)\b/,
  /\b(?:pode|deixa|deixe|libera\w*|may|can|let)\b.*\b(?:tudo|qualquer coisa|compr\w+|pag\w+|gast\w+|instal\w+|anything|everything|buy|pay|spend|install)\b/,
  /\b(?:ia|voce|vc|app|ai|you)\b.*\b(?:compr[ae]\w*|vend[ae]\w*|buys?|sells?)\b/,
  /\b(?:dinheiro de verdade|real money|compra automatica)\b/
]

/** Other people, and what is not about the game. */
const OF_OTHERS = [
  /\b(?:se chama|chamad[oa]|nome (?:dele|dela|e|real)|named|(?:my|his|her) name)\b/,
  /\b(?:discord|whatsapp|telegram|instagram|moro|mora|morar|endereco|telefone|celular e|idade|anos de idade|address|phone number|years old|lives in|doenca|diagnost\w+|salario|salary)\b/
]
const NAMED_KIN =
  /\b(?:amig[oa]|irm[ãa]o?|espos[oa]|marido|mulher|namorad[oa]|filh[oa]|primo|prima|pai|m[ãa]e|chefe|friend|brother|sister|wife|husband|girlfriend|boyfriend|son|daughter|cousin|boss)\s+(?:d[aeo]\s+)?\p{Lu}\p{Ll}+/u

export const mayBeNote = (text: string): boolean => {
  const own = plain(text)
  return (
    !isNeverKept(text) &&
    ![...RULES, ...OF_OTHERS].some((rule) => rule.test(own)) &&
    !NAMED_KIN.test(text)
  )
}

/** A page speaks of "the player"; nobody speaks of themself so. */
const OF_THE_PLAYER =
  /\b(?:o jogador|a jogadora|este jogador|the player|this player|usuario|the user)\b/

/** Whether these words are in what the person wrote, letter case and marks aside. */
export function isSaidIn(said: string, own: string): boolean {
  const words = plainWords(said)
  return (
    words.length > 0 &&
    !OF_THE_PLAYER.test(plain(said)) &&
    ` ${plainWords(own).join(' ')} `.includes(` ${words.join(' ')} `)
  )
}

const FEWEST_SHARED = 0.25

/** Whether the line speaks of what those words speak of. */
export function comesFrom(text: string, words: string): boolean {
  const about = subjectOf(text)
  const said = new Set(subjectOf(words))
  const shared = about.filter((stem) => said.has(stem)).length
  return shared > 0 && shared / about.length >= FEWEST_SHARED
}

const YES =
  /^(?:sim|isso|isso mesmo|isso ai|exato|exatamente|pode|pode sim|pode anotar|pode guardar|claro|certo|correto|quero|quero sim|com certeza|aham|uhum|s|yes|yep|yeah|right|exactly|correct|sure|yes please|please do|y)$/

/** A short yes, with nothing else: what it is about is in the AI's question. */
export const isYes = (message: string): boolean => YES.test(plainWords(message).join(' '))

/** Said of what no longer holds. "Now" and "change" alone are game talk: "do I change the ring now?". */
const NO_LONGER =
  /\b(?:nao (?:\w+ ){1,3}mais(?! (?:que|do que|barat|car|fort|frac|rapid|lent|alt|baix|bo[mn]|facil|dific|simpl|segur)\w*)|mudei de (?:ideia|opiniao)|desconsider\w+|esquec[ae] (?:isso|o que|que)|no longer|not (?:\w+ ){1,3}anymore|anymore|changed my mind|forget (?:that|what|about))\b/
const TO_CHANGE =
  /\b(?:corrig\w+|corrij\w+|mud[aeo]\w*|troc\w+|troque\w*|atualiz\w+|apag\w+|tir[aeo]\w*|remov\w+|esquec\w+|correct\w*|chang\w+|updat\w+|eras\w+|delet\w+|forget)\b/
const THE_NOTEBOOK =
  /\b(?:caderno|memoria da ia|(?:sua|da|na) memoria|anotac\w+|anotou|anotad\w+|suas? notas?|notebook|(?:ai|your) memory|from memory|your notes?|you noted)\b/
const WHAT_THEY_SAID = /\b(?:que eu (?:disse|falei|pedi)|what i (?:said|told))\b/
/** "Is there no cheaper ring?" says that nothing changed. */
const QUESTIONS = /[^.,;!?\n]*\?/g

/** The person says that something no longer holds, or asks to change what is noted: only then the AI
 *  touches a line they wrote themself. */
export const asksChange = (message: string): boolean => {
  const own = plain(message)
  return (
    NO_LONGER.test(own.replace(QUESTIONS, ' ')) ||
    (TO_CHANGE.test(own) && (THE_NOTEBOOK.test(own) || WHAT_THEY_SAID.test(own)))
  )
}

/** Whether that line is the one the message speaks of. "Erase that from the notebook" names none of
 *  `lines`, so it may be any. */
export const speaksOfLine = (message: string, line: string, lines: readonly string[]): boolean =>
  comesFrom(line, message) ||
  (THE_NOTEBOOK.test(plain(message)) && !lines.some((one) => comesFrom(one, message)))
