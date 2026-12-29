/** Only what is surely better by more is here, as the whole line: a word of it alone would take
 *  "Chaos Damage taken" or "Ignite Duration on you" for something good. */
type Words = {
  readonly things: string
  /** What stands between two things of a line. */
  readonly and: string
  readonly lines: (things: string) => readonly string[]
}

const DAMAGE =
  '(?:(?:physical|fire|cold|lightning|chaos|elemental|spell|attack|melee|projectile|area|minion|bow|thorns|critical|critical spell) )*damage(?: bonus)?'
const FOR = '(?: (?:for|to|with) (?:spells?|attacks?|spell damage|attack damage|bows|minions))?'
const RESISTANCE = '(?:fire|cold|lightning|chaos|elemental) resistances?'

const ENGLISH: Words = {
  things: [
    '(?:maximum )?(?:life|mana|energy shield|rage)',
    '(?:life|mana) regeneration(?: rate)?',
    'energy shield recharge rate|cooldown recovery rate',
    'armour|evasion(?: rating)?|accuracy(?: rating)?|spirit|(?:global )?defences',
    '(?:all |any )?attributes?|strength|dexterity|intelligence',
    `(?:maximum )?(?:all )?(?:maximum )?(?:${RESISTANCE}|resistances?)`,
    '(?:fire|cold|lightning|chaos)(?= and )',
    '(?:attack|cast|movement|skill) speed|attack and cast speed|attacks per second',
    '(?:melee )?critical hit chance|(?:maximum )?block chance|chance to block',
    'stun threshold|elemental ailment threshold',
    'rarity of items found',
    'level of all (?:[a-z]+ )*skills',
    DAMAGE
  ].join('|'),
  and: ', | and ',
  lines: (things) => [
    `(?:increased |more )?${things}${FOR}(?: per second)?(?:: …)?`,
    `adds ${DAMAGE}${FOR}`,
    `minions (?:deal|have) … (?:increased )?${things}`,
    '(?:gain|grants?) … (?:life|mana) per enemy (?:killed|hit)(?: with attacks)?',
    'regenerate … (?:of (?:your )?maximum )?(?:life|mana) per second',
    `(?:attacks |minions )?gain … of ${DAMAGE} as extra ${DAMAGE}(?: of (?:all elements|a random element))?${FOR}`,
    'gain … of maximum (?:life|mana) as extra maximum energy shield',
    `(?:damage penetrates|(?:attacks|hits) with this weapon penetrate) … ${RESISTANCE}`,
    `leech(?:es)? … of ${DAMAGE} as (?:life|mana)`,
    'damage taken recouped as (?:life|mana)'
  ]
}

const KIND =
  '(?: (?:físico|mágico|elétrico|elemental|crítico|corpo a corpo|de (?:fogo|frio|caos|ataque|projétil|área|espinhos)))'
const DANO = `dano${KIND}*`
const ELEMENT = '(?:de fogo|de frio|de caos|elétrico|fogo|frio|caos)'
const RESISTENCIA = `resistências?(?: a dano ${ELEMENT}(?: e ${ELEMENT})?| elementa(?:l|is))?`
const COM =
  '(?: (?:com (?:arcos|ataques|magias)|de magias|a magias|aos ataques|de dano de ataque|dos lacaios))?'

const PORTUGUESE: Words = {
  things: [
    '(?:vida|mana|escudo de energia|fúria)(?: máxim[ao]s?)?',
    '(?:velocidade de )?regeneração de (?:vida|mana)(?: e (?:vida|mana))?',
    'velocidade de recarga(?: do escudo de energia)?',
    'armadura|evasão|precisão|espírito|defesas(?: globais)?',
    '(?:todos os |qualquer )?atributos?|força|destreza|inteligência',
    `(?:todas as )?${RESISTENCIA}(?: máximas?)?`,
    'velocidade de (?:ataque(?: e de conjuração)?|conjuração|movimento|habilidades)',
    `chance de (?:golpe crítico(?: corpo a corpo)?|bloqueio)(?: máxima)?|bônus de ${DANO}`,
    'resistência-limite a (?:atordoamento|afecções elementais)',
    'raridade d[eo]s? itens encontrados',
    'nível de todas as habilidades(?: [a-zà-ú]+)*',
    DANO
  ].join('|'),
  and: ', | e (?:à |ao |a |às |aos )?',
  lines: (things) => [
    `(?:a |para |de )?${things}${COM}(?: aumentad[ao]s? em …| por segundo|: …)?`,
    // The two numbers are out of the name.
    `adiciona de de ${DANO}${COM}`,
    `lacaios (?:têm|causam) (?:[ao] )?${things} aumentad[ao]s? em …`,
    '(?:ganha|concede) … de (?:vida|mana) por inimigo (?:morto|atingido)(?: com ataques)?',
    'regenera … (?:de|da|do) (?:vida|mana)(?: máxim[ao])? por segundo',
    `(?:ataques ganham|lacaios ganham|ganha) … d[eo] ${DANO} como (?=.*adicional)${DANO}(?: adicional)?(?: de (?:todos os elementos|um elemento aleatório))?(?: adicional)?${COM}`,
    'ganha … de (?:vida máxima|mana máximo) como escudo de energia máximo adicional',
    `(?:dano ignora|(?:ataques|acertos) com esta arma ignoram) … das? ${RESISTENCIA}`,
    `(?:do )?${DANO.replace('dano', 'dano(?: de ataques físicos)?')} é roubado como (?:vida|mana)`,
    '(?:do )?dano sofrido é recuperado como (?:vida|mana)'
  ]
}

const LINES = [ENGLISH, PORTUGUESE].flatMap(({ things, and, lines }) =>
  lines(`(?:${things})(?:(?:${and})(?:${things}))*`).map((line) => new RegExp(`^(?:${line})$`, 'i'))
)

/** False also when nobody can tell: then the two values are shown, and neither is called better. */
export const isBetterByMore = (name: string): boolean => LINES.some((line) => line.test(name))
