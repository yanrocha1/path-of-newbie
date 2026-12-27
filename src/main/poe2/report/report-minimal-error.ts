import { CUT } from './report-redaction'

/** As many words as `carlos ponto silva arroba gmail p` has. */
const WORDS_LOST = 6
const ELLIPSIS = /\.{3,}|…/g
const NAMES_THE_ERROR = /^[\p{L}\p{N}_]*(?:Error|Exception):$/u
const OPENS_A_QUOTE = /(?<![\p{L}\p{N}])["'`](?=\S)/gu

/** Where the piece that was cut began: some words back, or the quote it was in. */
function startOfCut(text: string, from: number, end: number): number {
  let start = end
  for (let word = 0; word < WORDS_LOST; word++) {
    let edge = start
    while (edge > from && /[ \t]/.test(text[edge - 1]!)) {
      edge--
    }
    while (edge > from && !/\s/.test(text[edge - 1]!)) {
      edge--
    }
    if (NAMES_THE_ERROR.test(text.slice(edge, start).trim()) || edge === start) {
      break
    }
    start = edge
  }
  const near = Math.max(from, end - 300)
  const quote = [...text.slice(near, end).matchAll(OPENS_A_QUOTE)].at(-1)
  return quote && !text.slice(near + quote.index + 1, end).includes(quote[0])
    ? Math.min(start, near + quote.index)
    : start
}

/** Orca shortens errors before we see them, and half an e-mail looks like none: the edge goes too. */
export function withoutCutEnds(text: string): string {
  let clean = ''
  let kept = 0
  for (const { 0: dots, index } of text.matchAll(ELLIPSIS)) {
    if (index < kept) {
      continue
    }
    clean += text.slice(kept, startOfCut(text, kept, index)) + CUT
    kept = index + dots.length
    // At the start, or glued to it, the piece that was cut is the one that follows.
    const next = text.slice(kept, kept + 300)
    kept += (text.slice(0, index).trim() ? /^\S*/ : /^[ \t]*(?:\S+[ \t]*){0,6}/).exec(next)![0]
      .length
  }
  return clean + text.slice(kept)
}

const QUOTED =
  /(?<![\p{L}\p{N}])(["'`])((?:(?!\1)[^\r\n]|\1(?=[\p{L}\p{N}])){0,300})\1(?![\p{L}\p{N}])/gu
const SAFE_IN_QUOTES = /^(?:E[A-Z0-9_]{2,30}|app[\\/][^\s]*|\[\*\*\*\])$/
const PROPERTY = /\((?:reading|setting) $/
const FRAME = /^\s*at\s/
const OWN_FRAME = /(?<![\p{L}\p{N}])(?:app[\\/]|node:)/u
/** English messages have capitals only at their start: in the middle they are somebody or something. */
const CAPITALISED =
  /(?<=[\p{L}\p{N},)\]] )\p{Lu}[\p{Ll}'’]+(?:[ -]\p{Lu}[\p{Ll}'’]+)*(?![\p{L}\p{N}_:(.])/gu
const KNOWN =
  /^(?:Error|Failed|Cannot|Claude|Codex|Anthropic|Windows|Electron|Chrome|Node|React|Object|Array|String|Number|Function|Promise|Map|Set|Symbol|Date|Path|Building|Newbie|Unexpected|Invalid|Please|Not|The|This)$/

/** What a person writes to an AI speaks of itself; what a program says of a failure does not. */
const FIRST_PERSON =
  /(?<![\p{L}\p{N}_'’-])(?:eu|meus?|minhas?|mim|comigo|quero|queria|gostaria|preciso|estou|tenho|posso|fa[cç]o|jogo com|voc[eê]|vc|i|i['’]m|i['’]ve|my|mine|me)(?![\p{L}\p{N}_/'’-])/iu
/** Lines of the game's log, its chat among them. */
const GAME_LOG = /(?:\[(?:INFO|DEBUG|WARN|CRIT) Client \d+\]|[@#$%&](?:From|To|De|Para)\s).*$/u
/** `org-AbC123`, `user_0192`: they lead to an account as well as its name does. */
const ACCOUNT_ID =
  /(?<![\p{L}\p{N}])(?:org|user|usr|acct|account|team|proj|project|customer|cus|sub)[-_](?=[\w-]*\d)[\w-]{4,}/giu
const USER_NAMED =
  /(?<![\p{L}\p{N}_])((?:usu[aá]rio|user|username|account|conta)\s+)(?!(?:is|was|has|have|had|not|no|does|did|must|may|can|cannot|could|should|needs?|with|without|from|in|at|on|to|and|or|for|of|by|after|before|input|data|agent|settings?|config|profile|messages?|names?|ids?|info|check|request\p{L}*|session|turn|limits?|plan|list|switch|\p{L}+(?:ed|ing|ou|eu|iu)|n[aã]o|j[aá]|sem|est[aá]|[eé]|foi|deve|pode|precisa|atual|local|em|do|da|de)(?![\p{L}\p{N}]))[\p{L}\p{N}][\p{L}\p{N}._-]*/giu

/** It goes from the last `:` before it on: what comes before says what failed. */
function withoutConversation(line: string): string {
  const first = FIRST_PERSON.exec(line)
  if (!first) {
    return line
  }
  const label = line.slice(0, line.lastIndexOf(': ', first.index) + 1)
  return label ? `${label} ${CUT}` : CUT
}

function minimalMessage(line: string): string {
  return withoutConversation(line.replace(GAME_LOG, CUT))
    .replace(ACCOUNT_ID, CUT)
    .replace(USER_NAMED, `$1${CUT}`)
    .replace(QUOTED, (found: string, quote: string, inside: string, at: number, whole: string) =>
      SAFE_IN_QUOTES.test(inside) || PROPERTY.test(whole.slice(Math.max(0, at - 9), at))
        ? found
        : `${quote}${CUT}${quote}`
    )
    .replace(CAPITALISED, (found) =>
      found.split(/[ -]/).every((word) => KNOWN.test(word)) ? found : CUT
    )
}

/** Errors enter with nobody choosing them, so what may be somebody's goes, needed or not. */
export function minimalError(redacted: string): string {
  return redacted
    .split('\n')
    .filter((line) => !FRAME.test(line) || OWN_FRAME.test(line))
    .map((line) => (FRAME.test(line) ? line : minimalMessage(line)))
    .join('\n')
}
