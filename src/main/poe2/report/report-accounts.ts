const WORD = String.raw`(?:nome\s+d[aeo]\s+)?(?:contas?|personage(?:m|ns)|boneco|char)(?:\s+d[oe]\s+(?:jogo|poe\s?2?|path of exile))?|(?:poe\s?2?\s+|game\s+)?account(?:[\s_-]?name)?|(?:character|char|profile)(?:[\s_-]?name)?|nick(?:name)?|apelido`
const PERSON = String.raw`log-?in|usu[aá]rio|user(?:[\s_-]?name)?`
/** What follows "my account is" in an ordinary complaint, and the classes of the game. */
const NOT_A_NAME =
  /^(?:uma?s?|o|a|os|as|de|d[ao]s?|n[ao]s?|em|j[aá]|n[aã]o|muito|sempre|nunca|ainda|nov[ao]|lent[ao]|ruim|bo[am]|outr[ao]|ess[ae]|est[ae]|igual|on|off|an|the|not|never|always|still|too|very|slow|new|now|in|out|at|to|by|being|sent|back|gone|lost|kept|set|shown|stuck|level|n[ií]vel|null|undefined|none|nenhum|warrior|sorceress|witch|ranger|huntress|mercenary|monk|druid|guerreir[ao]|feiticeir[ao]|brux[ao]|patrulheir[ao]|ca[cç]ador[a]?|mercen[aá]ri[ao]|monge|druid[ao]|infernalist|lich|stormweaver|chronomancer|deadeye|pathfinder|titan|warbringer|invoker|acolyte|witchhunter|gemling|amazon|ritualist)$/iu
/** "Minha conta é desconectada" tells no name; "minha conta é Exilado" does. */
const HAPPENED_TO_IT = /^\p{Ll}+(?:[aeiu]d[ao]s?|ed|ing)$/u
const NAME = String.raw`[\p{L}\p{N}_](?:[\p{L}\p{N}_'-]|\.(?=[\p{L}\p{N}]))*(?:#\d{3,6})?`

const LABELLED = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(${WORD})(["'\\]*\s*[:=]\s*(?:\\?["'])?)(${NAME})([^\r\n,;})\]"']*)`,
  'giu'
)
/** The rest of a name with spaces; the sentence that may follow it stays. */
const MORE_NAMES = /^(?:[ \t]+\p{Lu}[\p{L}\p{N}_-]*)+/u
const SAID = new RegExp(
  String.raw`(?<![\p{L}\p{N}])((?:minhas?|meus?|my|a|o|the|nome|name)\s+(?:${WORD}|${PERSON})\s+(?:é|eh|e'|era|se\s+chama|chama(?:va)?|is\s+(?:called|named)|is|was)\s+["']?)(${NAME})([^\r\n,;})\]"']*)`,
  'giu'
)
/** `é o Exilado`, `Bruxa do Zé`: small words and classes first, and then somebody. */
const SMALL_WORD = /^[ \t]*((?:[\p{L}\p{N}_'-]|\.(?=[\p{L}\p{N}]))+)/u
const SOMEBODY = /^[ \t]*(\p{Lu}(?:[\p{L}\p{N}_'-]|\.(?=[\p{L}\p{N}]))*)/u
const MOST_SMALL_WORDS = 4
/** `meu personagem Exilado`: the capital is what tells the name, so this one minds it. */
const BESIDE =
  /(?<![\p{L}\p{N}])((?:[Pp]ersonagem|[Bb]oneco|[Cc]har(?:acter)?|[Cc]onta|[Aa]ccount|[Nn]ick|[Aa]pelido)\s+["']?)(\p{Lu}[\p{L}\p{N}_'-]{2,})/gu
const NOT_OF_A_PERSON =
  /^(?:Steam|Epic|GGG|PoE|POE2?|Path|Claude|ChatGPT|OpenCode|Gemini|Antigravity|OpenAI|Anthropic|Google|Windows|Premium|Plus|Pro|Max)$/
/** Lines of the game's own log and chat. */
const IN_THE_LOG = [
  /@(?:From|To|De|Para)\s+(?:<[^>\r\n]{1,40}>\s*)?([\p{L}\p{N}_-]{3,40})(?=\s*:)/gu,
  /(?<![\p{L}\p{N}_-])([\p{L}\p{N}_-]{3,40})(?=\s(?:\([^)\r\n]{1,40}\)\s)?(?:is now level \d|has been slain|has joined the area|has left the area))/gu,
  // "O app morreu" is an ordinary complaint, so these need the game's own marks around the name.
  /(?<![\p{L}\p{N}_-])([\p{L}\p{N}_-]{3,40})(?=\s\([^)\r\n]{1,40}\)\schegou ao nível \d)/gu,
  /(?<=\[\w+ Client \d+\] : )([\p{L}\p{N}_-]{3,40})(?= morreu\b)/gu
]
const WITH_NUMBER =
  /(?<![\p{L}\p{N}_'-])([\p{L}\p{N}_][\p{L}\p{N}_'-]{1,40})(\s?)#\s?\d{3,6}(?!\d)/gu
const COUNTED =
  /^(?:issues?|erros?|errors?|bugs?|pr|pull|ticket|n[uú]mero|number|n|no|c[oó]digo|code|linha|line|caso|case|o|a|the|do|da|em|in|item|build|mapa|map|vers[aã]o|version)$/iu

const GAME_SITE =
  /(?:pathofexile\.com|poe\.ninja|pathofexile2\.com|poe2?db\.tw|poe\.re)([/?#][^\s"'<>]*)/gi
const PROFILE = /(?:view-profile|\/account|\/profile|\/characters?)\/[^\s"'<>]*/gi
const ADDRESS_WORDS =
  /^(?:account|view-profile|profile|characters?|builds?|poe[12]?|www|xbox|sony|pc|items|passives|passive-tree|challenges|skills|reputation|overview)$/i

/** Names in a profile address: what comes after `account`, `profile` or `character`. */
function namesInAddress(address: string): string[] {
  const steps = address.split(/[/?#=&]+/)
  const first = steps.findIndex((step) =>
    /^(?:account|view-profile|profile|characters?)$/i.test(step)
  )
  return first === -1
    ? []
    : steps.slice(first + 1).filter((step) => step.length >= 3 && !ADDRESS_WORDS.test(step))
}

function isSaidName(name: string): boolean {
  return !NOT_A_NAME.test(name) && !HAPPENED_TO_IT.test(name)
}

function isNameBeside(name: string): boolean {
  return !NOT_A_NAME.test(name) && !NOT_OF_A_PERSON.test(name)
}

type Found = { before: string; name: string; after: string }

/** The name in what follows the label, if it holds one. */
function findName(words: string, isName: (word: string) => boolean): Found | null {
  let at = 0
  for (let skipped = 0; skipped <= MOST_SMALL_WORDS; skipped++) {
    const next = (skipped === 0 ? SMALL_WORD : SOMEBODY).exec(words.slice(at))
    if (next && isName(next[1]!)) {
      const end = at + next[0].length
      return {
        before: words.slice(0, end - next[1]!.length),
        name: next[1]!,
        after: words.slice(end)
      }
    }
    const small = SMALL_WORD.exec(words.slice(at))
    if (!small || !NOT_A_NAME.test(small[1]!)) {
      return null
    }
    at += small[0].length
  }
  return null
}

const isLabelledName = (word: string): boolean => !NOT_A_NAME.test(word)

function findNameIn(found: string, start: string, isName: (word: string) => boolean): string {
  const name = findName(found.slice(start.length), isName)
  return name ? name.name : ''
}

function cutName(
  found: string,
  start: string,
  isName: (word: string) => boolean,
  cut: string
): string {
  const name = findName(found.slice(start.length), isName)
  return name ? `${start}${name.before}${cut}${name.after.replace(MORE_NAMES, '')}` : found
}

/** Names that these texts tie to a game account, so they go from everywhere else too. */
export function gameNames(text: string): string[] {
  const addresses = [...text.matchAll(GAME_SITE), ...text.matchAll(PROFILE)].flatMap(([address]) =>
    namesInAddress(address)
  )
  const labelled = [...text.matchAll(LABELLED)].map((match) =>
    findNameIn(match[0], `${match[1]}${match[2]}`, isLabelledName)
  )
  const said = [...text.matchAll(SAID)].map((match) => findNameIn(match[0], match[1]!, isSaidName))
  const beside = [...text.matchAll(BESIDE)].map((match) => match[2]!).filter(isNameBeside)
  const logged = IN_THE_LOG.flatMap((line) => [...text.matchAll(line)].map((match) => match[1]!))
  const numbered = [...text.matchAll(WITH_NUMBER)]
    .filter((match) => !COUNTED.test(match[1]!))
    .map((match) => match[1]!)
  return [...addresses, ...labelled, ...said, ...beside, ...logged, ...numbered]
    .map((name) => name.replace(/[-#]\d+$/, ''))
    .filter((name) => name.length >= 3)
}

export function cutGameNames(text: string, cut: string): string {
  const clean = text
    .replace(WITH_NUMBER, (found: string, name: string) => (COUNTED.test(name) ? found : cut))
    .replace(LABELLED, (found: string, label: string, mark: string) =>
      cutName(found, `${label}${mark}`, isLabelledName, cut)
    )
    .replace(SAID, (found: string, start: string) => cutName(found, start, isSaidName, cut))
  const named = clean.replace(BESIDE, (found: string, start: string, name: string) =>
    isNameBeside(name) ? `${start}${cut}` : found
  )
  return IN_THE_LOG.reduce(
    (text, line) => text.replace(line, (found: string, name: string) => found.replace(name, cut)),
    named
  )
}
