/** Only what is surely better by more is here, as the whole line: a word of it alone would take
 *  "Chaos Damage taken" or "Ignite Duration on you" for something good. */
const DAMAGE =
  '(?:(?:physical|fire|cold|lightning|chaos|elemental|spell|attack|melee|projectile|area|minion|bow|critical|critical spell) )*damage(?: bonus)?'
const ENGLISH = [
  '(?:maximum )?(?:life|mana|energy shield|rage)',
  '(?:life|mana) regeneration(?: rate)?',
  'armour|evasion(?: rating)?|accuracy(?: rating)?|spirit',
  '(?:all |any )?attributes?|strength|dexterity|intelligence',
  '(?:maximum )?(?:all )?(?:maximum )?(?:fire|cold|lightning|chaos|elemental) resistances?|resistances?',
  '(?:fire|cold|lightning|chaos)(?= and )',
  '(?:attack|cast|movement) speed|attacks per second',
  'critical hit chance|(?:maximum )?block chance',
  'stun threshold|elemental ailment threshold',
  'rarity of items found',
  'level of all (?:[a-z]+ )*skills',
  DAMAGE
].join('|')
const FOR = '(?: (?:for|to|with) (?:spells?|attacks?|spell damage|attack damage|bows|minions))?'
const PORTUGUESE = [
  '(?:vida|mana|escudo de energia)(?: máxim[ao])?',
  'regeneração de (?:vida|mana)',
  'armadura|evasão|precisão|espírito',
  '(?:todos os )?atributos|força|destreza|inteligência',
  '(?:todas as )?resistências?(?: máximas?)?(?: (?:a|ao) (?:fogo|gelo|raio|caos)| elementa(?:l|is))?',
  'velocidade de (?:ataque|conjuração|movimento)',
  'chance de (?:acerto crítico|bloqueio)',
  'raridade de itens encontrados',
  'dano(?: (?:físico|crítico|elemental|de (?:fogo|gelo|raio|caos|feitiços?|ataques?)))?'
].join('|')

const LINES = [
  `(?:increased )?(?:${ENGLISH})(?:(?:, | and )(?:${ENGLISH}))*${FOR}(?: per second)?(?:: …)?`,
  `adds ${DAMAGE}${FOR}`,
  `minions (?:deal|have) … (?:increased )?(?:${ENGLISH})`,
  '(?:gain|grants?) … (?:life|mana) per enemy (?:killed|hit)(?: with attacks)?',
  `(?:${PORTUGUESE})(?:(?:, | e )(?:${PORTUGUESE}))*(?: aumentad[ao]s? em …|: …)?`
].map((line) => new RegExp(`^(?:${line})$`, 'i'))

/** False also when nobody can tell: then the two values are shown, and neither is called better. */
export const isBetterByMore = (name: string): boolean => LINES.some((line) => line.test(name))
