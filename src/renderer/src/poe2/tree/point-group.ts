import type { Poe2TreeNode } from '../../../../shared/poe2/tree'

/** What a point is for, in words a beginner knows, in the order the person always finds them. */
export const POINT_GROUPS = [
  'damage',
  'survive',
  'resources',
  'speed',
  'minions',
  'control',
  'skills',
  'other'
] as const
export type PointGroup = (typeof POINT_GROUPS)[number]

/** Read on the game's English lines, whatever language is on the screen. The first that fits wins:
 *  the narrow ones come before the wide words they contain ("damage taken" before "damage"). */
const RULES: readonly (readonly [PointGroup, RegExp])[] = [
  ['skills', /^Grants Skill:/],
  [
    'survive',
    /is taken from|threshold to|(stun|freeze|ailment) threshold|^take -\d|hits taken as|(?<!speed is )unaffected by|^remove |stun buildup empties/i
  ],
  // What it costs is not what it is for, even in one line.
  ['resources', /life costs?\b/i],
  // Buffs are not a defence because they are "on you".
  ['speed', /effect of arcane surge/i],
  [
    'other',
    /\bbuffs (on|linger on) you|archon buffs|rune-only sockets|increased skill effect duration/i
  ],
  [
    'minions',
    /\b(minions?|companions?|spectres?|zombies|skeletons?|tamed beasts?|offerings?|hounds?)\b/i
  ],
  // What the enemy suffers, before the same words said of the person.
  [
    'damage',
    /contributes to|explode|\bignore\b(?! all movement)|\bdecay\b|armour break duration|concentration|sacrific|blood fever|enem.* cannot regenerate|regeneration rate of targets|damage as extra|grants? .*increased .*damage|(enem|target|inflict).*(damage taken|take \d|life regeneration|resistance)|ice crystal|penetrat|break .*armour|broken armour|exposure|culling/i
  ],
  [
    'survive',
    /damage taken|less damage|hit you take|against you\b|\bon you\b|immun|cannot be (light|blind|crit)|avoid (being|death)|recoup|life leech|leech(es|ed)? (life|recover)|leeched as life|deflect|\bblock|armour also applies/i
  ],
  [
    'control',
    /\b(freeze|frozen|chills?|stun buildup|heavy stun|daze|pin|pinned|electrocut\w+|blind|slow(ed)?|hinder|maim|immobilis\w+|knockback|parried)\b/i
  ],
  [
    'speed',
    /\b(movement (speed|penalt\w+)|attack speed|cast speed|skill speed|bolt speed|your speed|reload|cooldown|warcry speed|onslaught|tailwind|arcane surge)\b/i
  ],
  [
    'survive',
    /\b(life|energy shield|armour|evasion|evade|resistances?|ward|guard|stun recovery|dodge)\b/i
  ],
  [
    'resources',
    /\b(mana|leech\w*|spirit|charges?|flasks?|charms?|rage|cost|reservation|energy|infusions?|glory|remnants?)\b/i
  ],
  [
    'damage',
    /\b(damage|critical|ailments?|ignites?|shocks?|poisons?|bleed\w*|accuracy|projectiles?|arrows?|pierce|chain|(?<!presence |surrounded )area|curses?|wither\w*|totems?|attacks?|spells?|slams?|aftershock|fissures?|impales?|grenades?|hazards?|traps?|warcr\w+|intimidate|flammability|fragments?|strikes?|hits|buried blade|limit for|to level of all)\b/i
  ]
]

/** What only happens sometimes is not what the line gives. */
const CONDITION =
  /,? \b(if|while|when|whenever|per|for each|for every|against(?! you)|during|after|with|equal to)\b.*/is
const ATTRIBUTES =
  /^[+-]?\d+%? (to|increased) (all |any )?(Strength|Dexterity|Intelligence|Attributes?)/
/** Whose they are, before what they lose: "Minions have 15% reduced Attack Speed". */
const WHOSE = String.raw`(?:[A-Z][\w' -]{0,60} (?:have|deal|has) )?`
const PRICE = new RegExp(
  String.raw`^(?:${WHOSE}\d+% (?:reduced|less)|-\d|Lose|Cannot|You have no|You take \d|Can only|Deal no|No |You cannot)|increased (?:life |mana )?costs?\b(?! efficiency)|increased .*detonation time|is halved|\d+% (?:slower|less quickly)|Hits against you have \d+% (?:more|increased)`,
  'i'
)
/** Always a price, whatever else the line says. */
const SURE_PRICE =
  /^Reserves \d|^Sacrifice|gain a Base Life Cost|to life costs?\b|maximum life converted|bypass\w* energy shield|reflected back|also applied to you\b|take damage equal to/i
/** Less of something that is bad for the person, or good for the enemy, is no price. */
const GOOD_LESS =
  /(?<!buffs )\bon you\b|\btaken\b|you take \d+% less|against you have \d+% (reduced|less)|requirements|\bcosts? \d|reduced .*\bcosts?\b(?! efficiency)|slowing|penalt|\bdelay\b|(reduced|less) .*detonation time|\bto (mana|spirit)\b.*per|(?<!duration on )enem|targets|charges used|less reservation|ice crystal|knockback|(rage|combo|buffs|curses|debuffs).* (slower|expire)|cannot be |bleeding|inherent (loss|rage)|no charge|skills lose|cannot avoid being/i

const SAYS_LITTLE =
  /increased Skill Effect Duration|bypasses|Movement Speed Penalty|Cannot be Blinded/

/** What the point costs: less of something of the person's, or more to pay. */
const takesAway = (line: string): boolean =>
  SURE_PRICE.test(line) || (PRICE.test(line) && !GOOD_LESS.test(line))

/** A price, a handful of attributes or skills that last longer: another line says more. */
const isStrong = (line: string): boolean =>
  !ATTRIBUTES.test(line) && !SAYS_LITTLE.test(line) && !takesAway(line)

const groupIn = (text: string): PointGroup | undefined =>
  RULES.find(([, words]) => words.test(text))?.[0]

/** What keeps somebody else alive does not keep the person alive. */
const SOMEBODY_ELSE =
  /^(Your )?(Allies|Totems|Shades|Enemies|Targets)\b(?!.*(against|from|before) you\b)/i

/** What it gives comes first, then the rest of the sentence, then when it happens. */
const groupOfLine = (line: string): PointGroup | undefined => {
  const all = line.replace(/^Body Armour grants /, '')
  const gives = all.replace(CONDITION, '')
  const group = groupIn(gives.split('\n')[0] ?? '') ?? groupIn(gives) ?? groupIn(all)
  return group === 'survive' && SOMEBODY_ELSE.test(line) ? 'other' : group
}

export type PointEffect = {
  readonly group: PointGroup
  /** How many of its lines are of the group. */
  readonly weight: number
}

/** The group of the first strong line that has one; a weak line only speaks when no strong one does. */
export function effectOf({ stats }: Pick<Poe2TreeNode, 'stats'>): PointEffect {
  const groups = stats.map(groupOfLine)
  const first = (fits: (line: string) => boolean): PointGroup | undefined =>
    groups.find((group, at) => group !== undefined && group !== 'other' && fits(stats[at] ?? ''))
  const group = first(isStrong) ?? first((line) => !takesAway(line))
  return {
    group: group ?? 'other',
    weight: group ? groups.filter((other) => other === group).length : 0
  }
}
