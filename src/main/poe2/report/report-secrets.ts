import { NEXT_CODE_LINES } from '../../../shared/poe2/report'

const PASSWORD = String.raw`senhas?|passwords?|passwd|pwd|pass(?:code|phrase)|tokens?|chaves?(?:\s+de\s+(?:api|acesso))?|(?:api|access|secret|auth)[\s_-]?keys?`
const SIGN_IN_CODE = String.raw`c[oó]digo\s+de\s+(?:acesso|verifica[cç][aã]o|login)|(?:verification|sign-?in|login|access|device)\s+codes?`
const PERSON = String.raw`log-?in|usu[aá]rio|user[\s_-]?name|user`

const HEADER = /\b((?:set-)?cookie|(?:proxy-)?authorization)["'\\]*\s*[:=][^\r\n]*/gi
const GAME_SESSION = /\bPOESESSID\b(?:["'\\\s:=]|\bis\b|é)*[^\s"'\\;,]*/giu
const LABELLED = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(${PASSWORD}|${SIGN_IN_CODE}|${PERSON})(["'\\]*\s*[:=]\s*)(?:\\?"(?:\\[^"\r\n]|\\"(?=[^\s,}\]])|[^"\\\r\n])*(?:\\?")?|'[^'\r\n]*'?|\S+[^\r\n,;})\]]*)`,
  'giu'
)

/** "The password is wrong" tells no password. */
const SAYS_HOW_IT_IS = String.raw`(?!(?:pedid|recusad|rejeitad|inv[aá]lid|incorret|corret|errad|obrigat|aceit|salv|esquecid|expirad|vencid|necess|muito|sempre|nunca|n[aã]o|required|needed|wrong|invalid|incorrect|correct|rejected|refused|accepted|asked|not|never|always|saved|missing|too|empty|expired|forgotten)\p{L}*(?![\p{L}\p{N}]))`
const SAID = new RegExp(
  String.raw`(?<![\p{L}\p{N}])((?:${PASSWORD}|${SIGN_IN_CODE})(?:\s+(?:nov[ao]|antig[ao]|atual|d[aoe]s?|n[ao]|del[ae]|meu|minha|conta|jogo|site|e-?mail|for|of|the|my|game|account)){0,4}\s+(?:é|eh|e'|era|foi|seria|is|was)\s+)${SAYS_HOW_IT_IS}(?:[^\r\n.,;!?]|[.,;!?](?=\S))+`,
  'giu'
)
const CHANGED = new RegExp(
  String.raw`(?<![\p{L}\p{N}])((?:troqu|troc|mud|alter|chang|set|reset)\p{L}*\s+(?:(?:a|minha|the|my)\s+)?(?:${PASSWORD})\s+(?:para|pra|to)\s+)(?:[^\r\n.,;!?]|[.,;!?](?=\S))+`,
  'giu'
)
const NOT_THE_PASSWORD = String.raw`(?!(?:d[aoe]s?|n[ao]s?|e|mas|que|para|pra|com|cert[ao]|errad[ao]|corret[ao]|nov[ao]|antig[ao]|v[aá]rias|duas|tr[eê]s|de\s+novo|in|on|and|but|to|for|of|that|again|twice|is|was|é|era|foi|field|box)(?![\p{L}\p{N}]))`
const TYPED = new RegExp(
  String.raw`(?<![\p{L}\p{N}])((?:digit|us|coloc|coloqu|bot|p[ou]|typ|enter|tr)\p{L}*\s+(?:(?:a|o|minha|meu|the|my|sua|your|essa?|esta|this)\s+)?(?:${PASSWORD})\s+)${NOT_THE_PASSWORD}["']?[^\s"']+`,
  'giu'
)
/** `senha casa-azul`, with no verb: only what no sentence would hold there. */
const BESIDE = new RegExp(
  String.raw`(?<![\p{L}\p{N}])((?:${PASSWORD})\s+)(?=\S{4})(?=[^\s\d]*\d|\p{L}+[^\p{L}\s.,;:!?)"'\]]+\p{L})\S+`,
  'giu'
)

const CODE =
  /(?<![\p{L}\p{N}_])([Cc](?:[óo]digos?|odes?|ÓDIGO|ODE)|PIN|OTP|2FA)(?![\p{L}\p{N}_])([^\r\n.;!?]{0,60}?)(?<![\p{L}\p{N}_-])(\d{3}[ -]\d{3}|\d{4,10}|[A-Z0-9]{3,8}-[A-Z0-9]{3,8}|(?=[A-Z]*\d)[A-Z0-9]{5,12})(?![\p{L}\p{N}_-])/gu
const CODE_IS =
  /(?<![\p{L}\p{N}_])((?:c[óo]digo|code|pin)(?:\s+(?:é|eh|era|foi|is|was)\s+|\s*[:=]\s*))(?=[^\s\d]*\d)[\p{L}\p{N}-]{4,}/giu
const OF_AN_ERROR =
  /(?:erro|error|exit|sa[íi]da|status|http|retorno|return|windows|falha|fail)\p{L}*[\s_:-]*$/iu
const NAMES_AN_ERROR = /erro|exit|sa[íi]da|status|http|retorno|return|falha|fail/i
const DEVICE_CODE =
  /(?<![\p{L}\p{N}-])(?=[A-Z-]*\d)(?=[\d-]*[A-Z])[A-Z0-9]{4}-[A-Z0-9]{4,5}(?![\p{L}\p{N}-])/gu

const SHORT_KEY = new RegExp(
  String.raw`(?<![A-Za-z0-9])(?:sk|pk|rk|gh[pousr]|github_pat|glpat|xox[a-z])[-_][\w-]{6,}${NEXT_CODE_LINES}`,
  'g'
)
const LONG_CODE = new RegExp(String.raw`([A-Za-z0-9+/_=-]{24,})(${NEXT_CODE_LINES})`, 'g')
const FILE_ENDING = /^\.(?:[cm]?[jt]sx?|css|html|asar|json)\b/
const WINDOWS_ID = /\bS-1-\d+(?:-\d+)+/g
/** Written with a colon, the shared redactor no longer takes it for a secret of the environment. */
const PLAIN_CODE =
  /^([ \t]*(?:ERR(?:OR)?_?CODE|EXIT_?CODE|STATUS(?:_?CODE)?|ERRNO))=(?=-?[A-Z0-9_]{1,40}[ \t]*$)/gm

function looksLikeCode(run: string, after: string): boolean {
  if (FILE_ENDING.test(after)) {
    return false
  }
  return (
    run.split('/').some((part) => part.length >= 20 && /\d/.test(part) && /[A-Za-z]/.test(part)) ||
    (run.length >= 40 && /\d/.test(run) && /[a-z]/.test(run) && /[A-Z]/.test(run))
  )
}

/** Passwords, keys and codes, labelled or said the way people say them. */
export function cutSecrets(text: string, cut: string): string {
  return text
    .replace(PLAIN_CODE, '$1: ')
    .replace(HEADER, `$1: ${cut}`)
    .replace(GAME_SESSION, `POESESSID ${cut}`)
    .replace(LABELLED, `$1$2${cut}`)
    .replace(SAID, `$1${cut}`)
    .replace(CHANGED, `$1${cut}`)
    .replace(TYPED, `$1${cut}`)
    .replace(BESIDE, `$1${cut}`)
    .replace(
      CODE,
      (found: string, word: string, between: string, _code: string, at: number, whole: string) =>
        NAMES_AN_ERROR.test(between) || OF_AN_ERROR.test(whole.slice(Math.max(0, at - 20), at))
          ? found
          : `${word}${between}${cut}`
    )
    .replace(CODE_IS, (found: string, start: string, at: number, whole: string) =>
      OF_AN_ERROR.test(whole.slice(Math.max(0, at - 20), at)) ? found : `${start}${cut}`
    )
    .replace(DEVICE_CODE, cut)
    .replace(SHORT_KEY, cut)
    .replace(WINDOWS_ID, cut)
    .replace(LONG_CODE, (found: string, run: string, next: string, at: number, whole: string) =>
      looksLikeCode(run, whole.slice(at + found.length, at + found.length + 8))
        ? cut
        : `${run}${next}`
    )
}
