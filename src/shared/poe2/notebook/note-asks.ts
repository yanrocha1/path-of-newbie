// Whether a message asks the AI to erase or change what it has noted. In doubt it does not: a wrong yes
// erases a line the person wrote. Every text here is already in lower case and without marks.

const any = (...words: readonly string[]): string => `(?:${words.join('|')})`

/** Never the memory of the PC. */
const NOT_HARDWARE =
  '(?! (?:ram|cache|leaks?|settings|usage|cards?|sticks?|limits?|virtual|interna|livre|cheia|de video|d[aeo]s? (?:pc|jogo|celular|computador|notebook|note|placa|windows|video)))'
const OLD_NAMES = any(
  'caderno',
  'anotac(?:ao|oes)',
  'suas? notas?',
  '(?:the|my|your) notebook',
  'your notes?'
)
const NEW_NAMES = `${any("(?:sua )?memoria d(?:a|e) ia'?", 'sua memoria', "(?:the |your )?ai(?:'s)? memory", 'memory of the ai', 'your memory')}${NOT_HARDWARE}`
const OWNER =
  '(?:tod[ao]s? |all (?:of )?)?(?:(?:o|a|os|as|meu|minhas?|suas?|esse|essas?|este|estas?|the|my|this|these|that) )?'
/** The same, where nobody needs to know which name it was. */
const EITHER_NAME = `${OWNER}(?:${OLD_NAMES}|${NEW_NAMES})\\b`
const NAME = `${OWNER}(?:(?<old>${OLD_NAMES})|(?<now>${NEW_NAMES}))\\b`
const FROM = '(?:d(?:o|a|e|os|as|esse|essas?|este|estas?)|from|out of|off) '
const IN = '(?:n(?:o|a|os|as|esse|essas?|este|estas?)|em|in|on) '

const ERASE = any('apag(?:a|ue|ar)', 'delet(?:a|e|ar)', 'erase')
const FORGET = any('esque(?:ce|ca|cer)', 'forget')
const TAKE = any('tir(?:a|e|ar)', 'remov(?:a|e|er)')
const CORRECT = any('corri(?:ge|ja|gir)', 'correct')
const SWAP = any('mud(?:a|e|ar)', 'tro(?:ca|que|car)', 'change')
const RENEW = any('atualiz(?:a|e|ar)', 'update')
/** Words the app took no request by before the name changed: they go with the new name only. */
const EMPTY = any('limp(?:a|e|ar)', 'esvazi(?:a|e|ar)', 'exclu(?:i|a|ir)', 'clear', 'wipe', 'empty')
const VERB = `(?:(?<erase>${ERASE})|(?<forget>${FORGET})|(?<take>${TAKE})|(?<correct>${CORRECT})|(?<swap>${SWAP})|(?<renew>${RENEW})|(?<empty>${EMPTY}))`

const THAT =
  '(?:(?:tudo )?(?:isso|isto|aquilo)|(?:ess[ae]|est[ae]|aquel[ae]) (?:linha|frase|parte|nota)|(?:all )?(?:that|this|it)(?: (?:line|note|part))?)'
const WHAT_IS_NOTED =
  '(?:tudo |isso |everything |all )?(?:(?:o )?que (?:(?:voce|vc) )?(?:anotou|tem anotado|esta anotado|ta anotado)|(?:what |that )?you noted)\\b'

const GREETING = `(?:${any('entao', 'agora', 'mas', 'ok', 'okay', 'oi', 'ola', 'opa', 'beleza', 'blz', 'por favor', 'pfv?', 'ei', 'e', 'tambem', 'so', 'then', 'now', 'but', 'hi', 'hey', 'just', 'also', 'please', 'pls', 'and')} +)*`
const POLITE = `(?:(?<polite>${any(
  'pode(?:ria)?(?: (?:voce|vc))?',
  'podia',
  'consegue',
  '(?<you>(?:voce|vc) (?:pode(?:ria)?|podia|consegue))',
  '(?:can|could|would|will) you'
)}|(?:eu )?(?:quero|queria|preciso|gostaria)(?: (?:de|que (?:voce|vc)))?|(?:i want|i need|i(?:'d| would) like)(?: you)? to)(?: (?:por favor|please|me))? )?`

/** What ends one thought and begins another: the place named after it is of the other. */
const NOT_THE_SAME = any(
  'mas|se|porque|pq|quando|ou|sem|como|conforme|segundo|igual|usando|com o que|pel[oa]s?|acordo|com base',
  'duvidas?|fotos?|prints?|anotad[oa]s?|marcad[oa]s?|escrit[oa]s?|salv[oa]s?',
  'but|if|because|when|or|without|per|using|based|according|ones?|listed|written|saved',
  'me|limpo|melhor|best|cache'
)
const between = (also: string): string =>
  `(?<object>(?: (?!(?:${NOT_THE_SAME}${also})\\b)[^\\s,:]+){0,12}?)`

const begun = (rest: string): RegExp => new RegExp(`^ *${GREETING}${POLITE}${VERB}${rest}`)
/** "Erase the AI memory", "correct the note of the bow". */
const ITSELF = begun(` ${NAME}`)
const NOTED = begun(` ${WHAT_IS_NOTED}`)
/** "Erase that I hate ice from the notebook", "erase from the notebook that I hate ice". */
const OUT_OF = begun(`${between('')} ${FROM}${NAME}`)
const WITHIN = begun(`${between('')} ${IN}${NAME}`)
/** "In the AI memory, erase that". */
const PLACE_FIRST = new RegExp(
  `^ *${GREETING}${IN}${EITHER_NAME} ?[,:] ?(?:${ERASE}\\b|(?:${TAKE}|${CORRECT}) ${THAT}\\b)`
)
const NO_MORE = new RegExp(
  `^ *${GREETING}(?:(?:eu )?nao quero (?:mais ${THAT}|${THAT} mais) ${IN}${EITHER_NAME}|i (?:don't|dont|do not) want ${THAT} ${IN}${EITHER_NAME} anymore\\b)`
)
const MENTIONED = new RegExp(`\\b${EITHER_NAME}`)
const ERASE_THAT = new RegExp(`^ *${GREETING}${ERASE} ${THAT} *$`)

const STARTS_WITH_THAT = new RegExp(`^ ?(?:${THAT}|tudo|everything)\\b`)
const THE_LINE = /^ ?(?:que|q|that)\b/
/** "Erase from the notebook that...", "erase from the notebook: ..." */
const SAID_AFTER = /^ ?(?::|(?:que|q|that)\b)/
const FOR_ANOTHER = /\b(?:por|para|pra|to|with)\b/
const OF_ANYTHING = /\b(?:coisas?|algo|algum\w*|things?|stuff|some\w*|any\w*|linhas|lines)\b/

/** Someone else does it, or it only tells when it happens. */
const NOT_ASKED =
  /^ *(?:(?:e|mas|and|but) )?(?:se|quando|quem|como|por que|porque|sempre que|toda vez|el[ea]s?|o (?:app|jogo|cara)|a ia|meu (?:amigo|irmao)|minha (?:amiga|irma)|if|when|whenever|who|why|how|he|she|it|they|the (?:app|ai|game)|my (?:friend|brother|sister))\b|\b(?:disse(?:ram)?|falou|falaram|diz|said|says|told)\b[^,]*,/
const TAKEN_BACK =
  /\b(?:brincadeira|brincando|mentira|nao precisa|deixa (?:quieto|pra la|para la)|esquece isso nao|just kidding|kidding|never ?mind|nvm)\b/
const ONLY_TOLD =
  /^ ?nao *$|^ (?:e|foi|era|seria|is|was|would|does|are) (?:o|a|um|uma|the|what|ruim|bom|bad|good|not|nao)\b|\b(?:se|quando|caso|toda vez|sempre|sozinh[oa]|if|when|whenever|unless|always|every time|by itself)\b/
const PLEASE_AT_END = /(?:^|[ ,])(?:ta|ok|okay|por favor|pfv?|pode ser|beleza|blz|please|pls) *$/
const WANTS_A_YES = /(?:^|[ ,])(?:ne|nao e|certo|right|isn't it|does it) *$/
const MANY =
  /(?:caderno|notebook|memoria|memory|memoria d[ae] ia|memory of the ai|oes|notes|notas)$/

type Clause = { readonly groups: Record<string, string | undefined>; readonly rest: string }

const found = (pattern: RegExp, text: string): Clause | null => {
  const match = pattern.exec(text)
  return match && { groups: match.groups ?? {}, rest: text.slice(match[0].length) }
}

function isOutOf({ groups, rest }: Clause): boolean {
  const object = groups.object ?? ''
  if (groups.erase || groups.empty) {
    return object !== '' || rest.trim() === '' || SAID_AFTER.test(rest)
  }
  if (groups.forget) {
    return STARTS_WITH_THAT.test(object) || THE_LINE.test(object) || SAID_AFTER.test(rest)
  }
  if (groups.take || groups.correct) {
    return isOneThought(object) && (object !== '' || SAID_AFTER.test(rest))
  }
  // "Change the boots of the notebook" is of the boots.
  return new RegExp(`^ ${THAT}$`).test(object)
}

function isWithin({ groups, rest }: Clause): boolean {
  const object = groups.object ?? ''
  if (groups.forget || !isOneThought(object)) {
    return false
  }
  if (groups.take || groups.swap) {
    return object === ''
      ? SAID_AFTER.test(rest)
      : STARTS_WITH_THAT.test(object) || THE_LINE.test(object) || FOR_ANOTHER.test(object)
  }
  return object !== '' || SAID_AFTER.test(rest)
}

/** "Take off the boots that are in the notebook, and look there" asks nothing of the notebook. */
const isOneThought = (object: string): boolean =>
  !/\b(?:e|and)\b/.test(object) &&
  !/\b(?:que|q|that|which|what)\b/.test(object.replace(/^ \S+/, ''))

function isAsked({ groups, rest }: Clause, isQuestion: boolean, isAll: boolean): boolean {
  const isToldAfter = SAID_AFTER.test(rest)
  if ((groups.empty && !groups.now) || (!isToldAfter && ONLY_TOLD.test(rest))) {
    return false
  }
  if (!isQuestion) {
    // "You can erase that from the notebook." tells how.
    return !groups.you
  }
  if (WANTS_A_YES.test(rest)) {
    return false
  }
  if (groups.polite) {
    // "Can you erase things from your memory?" asks what it can do.
    return (
      !OF_ANYTHING.test(groups.object ?? '') &&
      !((groups.erase || groups.take || groups.empty) && isAll && rest.trim() === '')
    )
  }
  return PLEASE_AT_END.test(rest) || /^(?: [^,]*)?, *\S|^ (?:e|and) /.test(rest)
}

function asksIn(clause: string, isQuestion: boolean): boolean {
  const itself = found(ITSELF, clause)
  const name = itself?.groups.old ?? itself?.groups.now ?? ''
  // "Forget the notebook" is to leave it alone.
  if (itself && !itself.groups.forget && isAsked(itself, isQuestion, MANY.test(name))) {
    return true
  }
  const noted = found(NOTED, clause)
  if (noted && !noted.groups.empty && isAsked(noted, isQuestion, false)) {
    return true
  }
  const out = found(OUT_OF, clause)
  if (out && isOutOf(out) && isAsked(out, isQuestion, false)) {
    return true
  }
  const within = found(WITHIN, clause)
  if (within && isWithin(within) && isAsked(within, isQuestion, false)) {
    return true
  }
  return !isQuestion && (PLACE_FIRST.test(clause) || NO_MORE.test(clause))
}

/** A clear request, to the AI, about its memory, the notes or the notebook. */
export function asksOfTheNotes(plainMessage: string): boolean {
  const message = plainMessage.replace(/[’‘]/g, "'").replace(/[^\S\n]+/g, ' ')
  if (TAKEN_BACK.test(message)) {
    return false
  }
  const sentences = message.match(/[^.;!?\n]+(?:[.;!?]+(?!\s|$)[^.;!?\n]+)*[.;!?]*/g) ?? []
  return sentences.some((sentence, at) => {
    // Half of something quoted is not theirs.
    if (NOT_ASKED.test(sentence) || (sentence.match(/["“”«»]/g) ?? []).length % 2 === 1) {
      return false
    }
    const text = sentence.replace(/[.;!?]+$/, '')
    const isQuestion = sentence.trimEnd().endsWith('?')
    const starts = [0, ...[...text.matchAll(/,/g)].map(({ index }) => index + 1)]
    return (
      starts.some((start) => asksIn(text.slice(start), isQuestion)) ||
      (!isQuestion && ERASE_THAT.test(text) && MENTIONED.test(sentences[at - 1] ?? ''))
    )
  })
}
