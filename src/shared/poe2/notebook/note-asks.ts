// Whether a message asks the AI to erase or change what it has noted: a verb that asks, and the memory of
// the AI, the notes or the notebook as what it is about. Words that only name a memory ask nothing: a wrong
// yes erases a line the person wrote. Every text here is already in lower case and without marks.

const any = (...words: readonly string[]): string => `(?:${words.join('|')})`

/** Never the memory of the PC. */
const NOT_HARDWARE =
  '(?! (?:ram|cache|leaks?|settings|usage|cards?|sticks?|limits?|virtual|interna|livre|cheia|de video|d[aeo]s? (?:pc|jogo|celular|computador|notebook|note|placa|windows|video)|of the (?:pc|game|computer|phone)))'
const OF_THE_PC =
  /\b(?:ram|pc|[gm]b|leaks?|vazamento|trav(?:a|ou|ando|amento)\w*|crash\w*|lag|fps|process[oe]s?|programas?|programs?|arquivos?|files?|drivers?|windows|computador|computer|celular|placa)\b/
const NOTES = any('anotac(?:ao|oes)', 'suas? notas?', 'your notes?')
const BOOK = any('caderno', '(?:the|my|your) notebook')
const OLD_NAMES = any(NOTES, BOOK)
const NEW_NAMES = `${any("(?:sua )?memoria d(?:a|e) ia'?", 'sua memoria', "(?:the |your )?ai(?:'s)? memory", 'memory of the ai', 'your memory')}${NOT_HARDWARE}`
/** Alone it may be the one of the PC, or the person's: only a plain "erase that from memory" is of the AI. */
const BARE = `(?<bare>(?:memoria|memory)${NOT_HARDWARE})`
const WHICH =
  '(?:(?:ultim[ao]s?|primeir[ao]s?|outr[ao]s?|antig[ao]s?|velh[ao]s?|dois|duas|\\d+|last|first|other|old) )?'
const OWNER = `(?:tod[ao]s? |all (?:of )?)?(?:(?:o|a|os|as|uma|meu|minhas?|suas?|ess[ae]s?|est[ae]s?|aquel[ae]s?|the|my|this|these|that|those) )?${WHICH}`
/** The same, where nobody needs to know which name it was. */
const EITHER_NAME = `${OWNER}(?:${OLD_NAMES}|${NEW_NAMES})\\b`
const NAME = `${OWNER}(?:(?<old>${OLD_NAMES})|(?<now>${NEW_NAMES}))\\b`
const OUT = '(?:d(?:o|a|e|os|as|ess[ae]s?|est[ae]s?)|from|out of|off) '
const IN = '(?:n(?:o|a|os|as|ess[ae]s?|est[ae]s?)|em|in|on) '

const ERASE = any('apag(?:a|ue|uem|ar)', 'delet(?:a|e|ar)', 'erase')
const FORGET = any('esque(?:ce|ca|cer)', 'forget')
const TAKE = any(
  'tir(?:a|e|ar)',
  'remov(?:a|e|er)',
  'take(?= (?:that|this|it|them) (?:out of|off) )'
)
const CORRECT = any('corri(?:ge|ja|gir)', 'correct')
const SWAP = any('mud(?:a|e|ar)', 'tro(?:ca|que|car)', 'change')
const RENEW = any('atualiz(?:a|e|ar)', 'update')
/** Words the app took no request by before the name changed: they go with the new name only. */
const EMPTY = any('limp(?:a|e|ar)', 'esvazi(?:a|e|ar)', 'exclu(?:i|a|ir)', 'clear', 'wipe', 'empty')

const GREETING = `(?:${any(
  'entao|agora|mas|ok|okay|oi|ola|opa|beleza|blz|ei|e|tambem|so|ia|assistente|cara|mano|valeu|sim|ja|ai|la',
  'then|now|but|hi|hey|just|also|and|yes|so|ai|well'
)} +)*`
const POLITE = any(
  '(?:(?:voce|vc|ce) )?(?:pode(?:ria)?|podia|consegue|conseguiria)(?: (?:voce|vc))?(?: me)?',
  'voce|vc',
  '(?:can|could|would|will) you|you (?:can|could|may)',
  '(?:eu )?(?:quero|queria|preciso|gostaria)(?: (?:de|que(?: (?:voce|vc))?))?',
  "(?:i want|i need|i(?:'d| would) like)(?: you)? to",
  '(?:da(?:ria)?|tem como|teria como|e possivel|tenta|tente|try to|faz(?: o)? favor de)(?: (?:para|pra)(?: (?:voce|vc))?)?'
)
const ASK = new RegExp(
  `^ *${GREETING}(?<polite>${POLITE} )?(?:(?<erase>${ERASE})|(?<forget>${FORGET})|(?<take>${TAKE})|(?<correct>${CORRECT})|(?<swap>${SWAP})|(?<renew>${RENEW})|(?<empty>${EMPTY}))(?:-[a-z]{1,3})?(?![\\w-])`
)

const THAT =
  '(?:(?:tudo )?(?:isso|isto|aquilo)(?: (?:ai|tudo))?|(?:ess[ae]s?|est[ae]s?|aquel[ae]s?) (?:linhas?|frases?|partes?|notas?)|(?:all )?(?:that|this|it|them)(?: (?:line|note|part))?)'
const WHAT_IS_NOTED =
  '(?:(?:tudo|isso|aquilo|(?:o|a|os|as) (?:coisas?|partes?|linhas?|frases?)|everything|all|the (?:parts?|lines?|things?)) )?(?:(?:o )?que (?:(?:voce|vc) )?(?:(?:tem|tinha|esta|estava|ta|foi) )?(?:anotou|anotad[oa]s?)|(?:what |that )?you noted)\\b'

/** What ends one thought and begins another: the place named after it is of the other. */
const NEVER = 'mas|but|duvidas?|fotos?|prints?|proveito|melhor|best|limpo|cache'
const ANOTHER = `${NEVER}|se|porque|pq|quando|ou|sem|como|conforme|segundo|igual|usando|com o que|pel[oa]s?|acordo|com base|anotad[oa]s?|marcad[oa]s?|escrit[oa]s?|salv[oa]s?|if|because|when|or|without|per|using|based|according|ones?|listed|written|saved|me`
const between = (without: string): string => `(?<object>(?: (?!(?:${without})\\b)[^\\s,:]+){0,20}?)`

const ITSELF = new RegExp(`^ ${NAME}`)
const MEMORY = new RegExp(`^ (?:(?:the|a) )?${BARE}\\b`)
const LAST_NOTE = /^ (?:the|your|my) (?:last|latest|first) notes?\b/
const NOTED = new RegExp(`^ ${WHAT_IS_NOTED}`)
/** "Erase that I hate ice from the notebook", "erase from the notebook that I hate ice". */
const OUT_OF = new RegExp(
  `^${between(NEVER)} (?:${OUT}${NAME}|(?:da|dessa|from(?: the)?|out of) ${BARE}\\b)`
)
const CHANGED_OF = new RegExp(
  `^${between(ANOTHER)} (?:${OUT}${NAME}|(?:da|dessa|from(?: the)?|out of) ${BARE}\\b)`
)
const WITHIN = new RegExp(
  `^${between(ANOTHER)} (?:${IN}${NAME}|(?:na|nessa|in(?: the)?) ${BARE}\\b)`
)
/** "In the AI memory, erase that". */
const PLACE = new RegExp(`^ *${GREETING}(?:${IN}|${OUT})${EITHER_NAME} ?[,:]? ?`)
const NO_MORE = new RegExp(
  `^ *${GREETING}(?:(?:eu )?nao quero (?:mais${between(ANOTHER)}|${THAT} mais) ${IN}${EITHER_NAME}|(?:eu )?nao quero mais ${OWNER}${NOTES}\\b|i (?:don't|dont|do not) want ${THAT} ${IN}${EITHER_NAME} anymore\\b)`
)
const MENTIONED = new RegExp(`\\b(?:${EITHER_NAME}|${any('anotou', 'anotad[oa]', 'you noted')}\\b)`)
const NOTED_THAT =
  /\b(?:anotou (?:que|errado)|anotad[oa] (?:que|errado)|errad[oa]|noted that|wrong)\b/

const ONLY_THAT = new RegExp(`^ ${THAT}$`)
const STARTS_WITH_THAT = new RegExp(`^ (?:${THAT}|tudo|everything)\\b`)
const THE_LINE =
  /^ (?:(?:[ao] )?(?:que|q)|that|(?:a|o|as|the) (?:partes?|linhas?|frases?|notas?|parts?|lines?|notes?))\b/
/** "Erase from the notebook that...", "erase from the notebook: ..." */
const SAID_AFTER = /^ ?(?::|(?:(?:[ao] )?(?:que|q)|that)\b)/
const INTO_ANOTHER = /^ (?:por|para|pra|to|with)\b/
const FOR_ANOTHER = /\b(?:por|para|pra|to|with)\b/
const AT_END =
  /^ *(?:,|$)|^ (?:tambem|agora|ja|logo|ai|pra mim|para mim|ta|ok|okay|too|now|for me|e|and)\b/
/** "Can you erase things from your memory?" asks what it can do. */
const OF_ANYTHING =
  /^ (?:(?:umas?|uns) )?(?:coisas?|algo|algum\w*|linhas|things?|stuff|some\w*|any\w*|lines)\b(?! (?:que|sobre|about|that))/
/** "You can change that in the notebook" only tells how; "does it erase" is no wish. */
const ONLY_TOLD =
  /^ ?nao *$|^ (?:e|foi|era|seria|is|was|would|does|are) (?:o|a|um|uma|the|what|ruim|bom|bad|good|not|nao)\b|\b(?:se|quando|caso|toda vez|sempre|sozinh[oa]|if|when|whenever|unless|always|every time|by itself)\b/

/** "Can you erase that by mistake?", "will you forget that?": what may happen, not a wish. */
const ONLY_WONDERED =
  /\b(?:after|before|during|ever|someday|accidentally|by (?:mistake|accident)|depois d\w+|antes d\w+|durante|algum dia|um dia|por (?:engano|acidente)|sem querer)\b/
const MAY_FORGET = new RegExp(
  `^ *${GREETING}(?:(?:voce|vc|ce)|(?:will|would) you) ${FORGET}\\b[^?]*\\?`
)
/** "Erase the build and write it in the notebook": the notebook is of the second verb. */
const THEN_ANOTHER =
  /\b(?:e|and|then|depois|para|pra|to) (?:(?:me|then|depois|ja) )?(?:anot\w+|guard\w+|salv\w+|escrev\w+|coloc\w+|coloqu\w+|po[er]\w*|bot[ae]\w*|marc\w+|marqu\w+|registr\w+|copi\w+|col[ae]|adicion\w+|deix\w+|mant\w+|us[ae]|peg\w+|v(?:e|er|eja)|olh\w+|write|save|note|put|add|keep|copy|store|leave|use|get|see|check|look)\b/
const AND_OR_THAT = /\b(?:e|and|que|q|that|which|what)\b/

/** Someone else does it, or it only tells when it happens. */
const OF_OTHERS =
  /^ *(?:(?:e|mas|and|but) )?(?:quem|onde|por que|sempre que|toda vez|who|whenever|why|how|quando|when)\b|\b(?<!\b(?:eu|eu te|i) )(?:disse(?:ram)?|falou|falaram|diz|said|says|told)\b(?: (?:pra|para|to) \w+)? *[,:]/
const MAYBE =
  /^ *(?:(?:e|mas|and|but) )?(?:se|como|porque|el[ea]s?|o (?:app|jogo|cara)|a ia|meu (?:amigo|irmao)|minha (?:amiga|irma)|if|because|he|she|it|they|the (?:app|ai|game)|my (?:friend|brother|sister))\b/
const TAKEN_BACK =
  /\b(?:brincadeira|brincando|mentira|nao precisa(?: mais)?|deixa (?:quieto|pra la|para la)|kidding|never ?mind|nvm)[\s.!]*$/
const COURTESY =
  /\b(?:por favor|por gentileza|faz favor|pfv?|pf|please|pls|(?:se|quando) (?:(?:voce|vc) )?(?:der|puder|possivel|for possivel)|(?:if|when) (?:you can|possible))\b/g
/** What may come before the verb with no comma. */
const AND_SO =
  /(?<=\b(?:e|entao|agora|mais|errad[oa]|tambem|logo|and|then|now|anymore|wrong|so|also)) (?=\w)/g
/** "I play no more bow erase that from the notebook". */
const BEFORE_THAT = new RegExp(` (?=(?:${ERASE}|${TAKE}) ${THAT} )`, 'g')
const NO_MORE_SO = /\b(?:mais|mudei|errad[oa]|anymore|no longer|changed|wrong)\b/
const FORGET_IT = new RegExp(
  `^ *${GREETING}(?:${POLITE} )?${FORGET} (?:isso|isto|aquilo|that|this|it)[\\s,.!?]*$`
)

type Groups = Record<string, string | undefined>

const isPlainMention = ({ bare }: Groups): boolean => bare === undefined

/** Whether these words after the verb make the notes what it is about. */
function isOfTheNotes(verb: Groups, said: string, isOfPc: boolean): boolean {
  const ends = (rest: string): boolean =>
    SAID_AFTER.test(rest) || !ONLY_TOLD.test(rest.split(',')[0]!)
  const itself = ITSELF.exec(said)
  if (itself && ends(said.slice(itself[0].length))) {
    const { old = '', now } = itself.groups ?? {}
    // "Forget the notebook" is to leave it alone.
    if (verb.forget) {
      return /^(?:anotacao|sua nota|your note)$/.test(old)
    }
    return !verb.empty || now !== undefined
  }
  if (verb.erase && !isOfPc) {
    const memory = MEMORY.exec(said)
    if (memory && AT_END.test(said.slice(memory[0].length))) {
      return true
    }
  }
  const last = (verb.erase ?? verb.take) && LAST_NOTE.exec(said)
  if (last && AT_END.test(said.slice(last[0].length))) {
    return true
  }
  const noted = NOTED.exec(said)
  if (noted && !verb.empty && ends(said.slice(noted[0].length))) {
    return true
  }
  const isErasing = Boolean(verb.erase ?? verb.forget ?? verb.take ?? verb.empty)
  return [isErasing ? OUT_OF : CHANGED_OF, WITHIN].some((place) => {
    const match = place.exec(said)
    if (!match) {
      return false
    }
    const groups = match.groups ?? {}
    const object = groups.object ?? ''
    const rest = said.slice(match[0].length)
    if (!ends(rest) || OF_ANYTHING.test(object) || (verb.empty && !groups.now)) {
      return false
    }
    if (THEN_ANOTHER.test(object)) {
      return false
    }
    const isNamed =
      object === ''
        ? SAID_AFTER.test(rest) ||
          AT_END.test(rest) ||
          INTO_ANOTHER.test(rest) ||
          (Boolean(verb.swap) && FOR_ANOTHER.test(rest.split(',')[0]!))
        : STARTS_WITH_THAT.test(object) || THE_LINE.test(object)
    // "The boots that are in the notebook" are not a line of it.
    const after = object.replace(/^ \S+/, '')
    if (
      !isNamed &&
      (place === OUT_OF ? /\b(?:que|q|that|which|what)\b/ : AND_OR_THAT).test(after)
    ) {
      return false
    }
    if (!isPlainMention(groups)) {
      return !isOfPc && (isNamed || (Boolean(verb.erase) && place === OUT_OF))
    }
    if (isNamed) {
      return !(verb.forget && place === WITHIN)
    }
    if (object === '') {
      return false
    }
    if (place === OUT_OF) {
      return !verb.forget
    }
    if (verb.erase) {
      return true
    }
    if (place === CHANGED_OF) {
      return Boolean(verb.correct) || INTO_ANOTHER.test(rest)
    }
    return (
      Boolean(verb.correct ?? verb.renew) ||
      FOR_ANOTHER.test(object) ||
      (Boolean(verb.swap) && INTO_ANOTHER.test(rest))
    )
  })
}

/** "You noted it wrong, erase that": the other words say what it is about. */
function isOfWhatWasSaid(verb: Groups, said: string, message: string): boolean {
  const what = said.split(',')[0]!.trimEnd()
  const isThat = what === '' || ONLY_THAT.test(what)
  if (verb.empty || !MENTIONED.test(message)) {
    return false
  }
  return verb.erase || verb.take || verb.correct || verb.forget
    ? isThat && !(what === '' && (verb.forget || verb.take))
    : NOTED_THAT.test(message) && (isThat || INTO_ANOTHER.test(said))
}

/** A clear request, to the AI, about its memory, the notes or the notebook. */
export function asksOfTheNotes(plainMessage: string): boolean {
  const message = plainMessage
    .replace(/[’‘]/g, "'")
    .replace(COURTESY, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ (?=[,.;!?])/g, '')
  if (TAKEN_BACK.test(message)) {
    return false
  }
  if (FORGET_IT.test(message)) {
    return !MAY_FORGET.test(message)
  }
  const isOfPc = OF_THE_PC.test(message)
  const sentences = message.match(/[^.;!?\n]+(?:[.;!?]+(?!\s|$)[^.;!?\n]+)*[.;!?]*/g) ?? []
  return sentences.some((sentence) => {
    const isSplit = /[,:]/.test(sentence)
    if (
      OF_OTHERS.test(sentence) ||
      (!isSplit && MAYBE.test(sentence)) ||
      // Half of something quoted is not theirs.
      (sentence.match(/["“”«»]/g) ?? []).length % 2 === 1
    ) {
      return false
    }
    const text = sentence.replace(/[.;!?\s]+$/, '')
    if (NO_MORE.test(text)) {
      return true
    }
    const isQuestion = sentence.trimEnd().endsWith('?')
    if (isQuestion && (ONLY_WONDERED.test(sentence) || MAY_FORGET.test(sentence))) {
      return false
    }
    const starts = [0]
    for (const { index } of text.matchAll(/[,:(]| - /g)) {
      starts.push(index + 1)
    }
    if (!MAYBE.test(sentence)) {
      for (const { index } of text.matchAll(AND_SO)) {
        starts.push(index)
      }
      for (const { index } of text.matchAll(BEFORE_THAT)) {
        if (
          NO_MORE_SO.test(text.slice(0, index)) &&
          !/\b(?:nao|que|not|don't|to)$/.test(text.slice(0, index))
        ) {
          starts.push(index)
        }
      }
    }
    return starts.some((start) => {
      const clause = text.slice(start).replace(/^- /, '')
      const place = PLACE.exec(clause)
      const verb = ASK.exec(place ? clause.slice(place[0].length) : clause)
      if (!verb?.groups) {
        return false
      }
      const said = verb.input.slice(verb[0].length)
      const { polite, erase, forget, take, correct } = verb.groups
      // "You erase that." tells, and "you erase that?" asks.
      if (/^(?:voce|vc) $/.test(polite ?? '') && !isQuestion) {
        return false
      }
      if (place) {
        const isThat = ONLY_THAT.test(said.split(',')[0]!) || SAID_AFTER.test(said)
        return Boolean(erase) || ((forget || take || correct) && isThat) || FOR_ANOTHER.test(said)
      }
      return isOfTheNotes(verb.groups, said, isOfPc) || isOfWhatWasSaid(verb.groups, said, message)
    })
  })
}
