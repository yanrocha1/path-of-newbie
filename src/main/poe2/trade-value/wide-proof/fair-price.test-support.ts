/** What each piece really sells for in the pretend market. Written from PRECOS-VISTOS.md before looking at
 *  how the app weighs anything. What that file does not have is invented, and says so. All in exalted. */
export type PricedLine = {
  /** Lower case, each number as "#". */
  readonly shape: string
  /** Its number over the best the game gives in this kind of piece. 1 for a line without a number. */
  readonly quality: number
  readonly made: 'explicit' | 'fractured' | 'crafted' | 'desecrated'
  /** Only from the rare pool that says what the piece triggers or changes. */
  readonly isRare: boolean
}
export type Priced = {
  readonly kind: string
  readonly rarity: 'Normal' | 'Magic' | 'Rare' | 'Unique'
  readonly name: string
  readonly lines: readonly PricedLine[]
  /** With the quality made equal: es, ar, ev, pdps, edps, chaos. */
  readonly numbers: Readonly<Record<string, number>>
  /** The best of each the game gives in this kind. */
  readonly tops: Readonly<Record<string, number>>
  readonly isCorrupted: boolean
  readonly isUnidentified: boolean
  readonly socketsAbove: number
  readonly itemLevel: number
  /** From 0 to 1, among those of its kind. */
  readonly baseRank: number
}

/** Everything adds up in the logarithm: so each good line multiplies the price. */
type Rule = readonly [line: RegExp, gain: number, kinds?: RegExp]
const CASTER = /^(?:wand|staff)$/
const MARTIAL = /^(?:quarterstaff|bow|crossbow|spear|flail|claw|dagger|talisman|trap|one-|two-)/
const JEWELLERY = /^(?:ring|amulet|belt)$/

/** The first that fits. Seen: marked. */
const RULES: readonly Rule[] = [
  // Seen: +1 alone from 3 divine with shield and Spirit.
  [/^# to level of all skills$/, 4.1, /^amulet$/],
  // Seen: 15 to 20 chaos on an amulet, 5 to 15 on a focus with cast speed, 3 on a dagger.
  [/^# to level of all spell skills$/, 5.7, /^amulet$/],
  [/^# to level of all (?:\w+ )?spell skills$/, 3],
  [/^# to level of all attack skills$/, 4],
  [/^# to level of all \w+ skills$/, 2.5],
  [/increased cast speed$/, 2.2, /^focus$/],
  [/increased cast speed$/, 2.5, /^jewel$/],
  [/increased cast speed$/, 1.7],
  // Seen: a jewel with shield and Herald 1 divine, with attack speed 30.
  [/^#% increased attack speed$/, 3.4, /^jewel$/],
  [/^herald skills deal #% increased damage$/, 3.4, /^jewel$/],
  [/^#% increased maximum energy shield$/, 2.4, /^jewel$/],
  // Seen: gloves with 127 of shield and 15% go for 9 chaos.
  [/^#% increased attack speed$/, 1.6, /^(?:gloves|quiver|ring)$/],
  [/^#% increased attack speed$/, 0.7, MARTIAL],
  [/^#% increased maximum energy shield$/, 1.2, JEWELLERY],
  [/^# to spirit$/, 1.3],
  [/^#% increased spirit$/, 1.5],
  // Seen: 7 to 10 chaos.
  [/^remnants you create have #% increased effect$/, 5, /^ring$/],
  // Seen: near its best, 1 exalted to 1 chaos.
  [/^#% increased chaos damage$/, 0.9, /^ring$/],
  [/^#% increased movement speed$/, 2.6, /^boots$/],
  [/^#% increased rarity of items found$/, 1.6, JEWELLERY],
  [/^# to maximum life$/, 1.2],
  [/^#% to all elemental resistances$/, 1],
  [/^#% to chaos resistance$/, 0.8],
  [/^#% to (?:fire|cold|lightning) resistance$/, 0.5],
  [/^# to all attributes$/, 0.5],
  [/^(?:#% more spell damage|gain #% of damage as extra)/, 1.4, CASTER],
  [/increased (?:spell|\w+ spell) damage$/, 1.1, CASTER],
  [/critical hit chance for spells$|critical spell damage bonus$/, 0.9, CASTER],
  [/^#% (?:increased critical hit chance|to critical damage bonus)$/, 1, MARTIAL],
  [/^adds # to # physical damage to attacks$/, 1.2],
  [/^adds # to # \w+ damage to attacks$/, 0.7],
  [/critical damage bonus/, 1.4, /^quiver$/],
  [/critical hit chance/, 1.1, /^quiver$/],
  [/^#% increased (?:projectile speed|damage with bow skills)$/, 0.8, /^quiver$/],
  [/^minions (?:deal #% increased damage|have #% increased maximum life)$/, 0.9],
  [/^#% increased critical/, 0.9, /^jewel$/],
  [/^# to maximum energy shield$/, 0.6, JEWELLERY],
  [/^# to maximum mana$/, 0.25],
  [/mana regeneration rate$/, 0.2],
  // All invented from here.
  [/amount recovered$|recovery rate$/, 1.1, /^flask$/],
  [/charge/, 1, /^(?:flask|charm)$/],
  [/quantity of items found in map$/, 3, /^tablet$/],
  [/pack size in map$|abyssal depths$/, 2.6, /^tablet$/],
  [/rarity of items found in map$/, 2, /^tablet$/],
  [/gold found|experience gain/, 0.7, /^tablet$/],
  [/honour resistance$/, 3.2, /^relic$/],
  [/sacred water|affliction$/, 1.4, /^relic$/],
  [/movement speed$|maximum honour$/, 2, /^relic$/],
  // Seen: nobody pays for these.
  [
    /thorns|stun threshold|per enemy killed|light radius|attribute requirements|accuracy rating|duration/,
    0.05
  ],
  [/^# to (?:strength|dexterity|intelligence)$/, 0.12]
]
/** The defences and the damage of the piece itself count in its totals. */
const IN_TOTALS =
  /^(?:# to (?:armour|evasion rating|maximum energy shield)|#% increased (?:armour|evasion rating|evasion|energy shield)(?:(?:,| and) .*)?|adds # to # \w+ damage|#% increased physical damage)$/
const OTHER = 0.2
/** Of the rare lines, those seen: this one opens the price, and these two are worth next to nothing. */
const SEEN_RARE: readonly (readonly [RegExp, number])[] = [
  [/engulf in darkness/, 1.9],
  [/impaling blade|toxic pustule/, 0.1]
]
/** Invented, and always the same for the same line: some are worth nothing, and some a fortune. */
const RARE_CLASSES = [0.1, 0.1, 0.5, 1.5, 2.5, 4, 5.5]

export function drawnFrom(text: string): number {
  let hash = 2_166_136_261
  for (const letter of text) {
    hash = Math.imul(hash ^ letter.codePointAt(0)!, 16_777_619)
  }
  return ((hash ^ (hash >>> 15)) >>> 0) / 4_294_967_296
}

type Curve = readonly (readonly [at: number, log: number])[]
function along(curve: Curve, at: number): number {
  const next = curve.findIndex(([from]) => from >= at)
  if (next === 0) {
    return curve[0][1]
  }
  const [from, to] = next === -1 ? curve.slice(-2) : [curve[next - 1], curve[next]]
  return from[1] + ((at - from[0]) / (to[0] - from[0])) * (to[1] - from[1])
}
/** Seen, by the total of energy shield of the piece. Boots without what 30% of speed adds. */
const SHIELD: Readonly<Record<string, Curve>> = {
  body: [
    [0, 0],
    [400, 1],
    [620, 3.6],
    [840, 6.1],
    [945, 8],
    [1072, 9.1],
    [1150, 10.1]
  ],
  helmet: [
    [0, 0],
    [150, 0.7],
    [280, 2.9],
    [350, 4.7],
    [424, 5.9],
    [483, 6.8],
    [546, 8.5]
  ],
  gloves: [
    [0, 0],
    [97, 1.9],
    [190, 4.8],
    [212, 6.3],
    [262, 7.4],
    [320, 8.4]
  ],
  boots: [
    [0, 0],
    [150, 0.4],
    [240, 2.6],
    [280, 3.9],
    [330, 4.7],
    [370, 6]
  ]
}
/** By the share of the best: a shield, a buckler and a focus have no price seen but the last, 1 to 5 exalted. */
const SHARED: Curve = [
  [0, 0],
  [0.4, 0.5],
  [0.6, 1.6],
  [0.8, 3],
  [1, 5]
]
/** Seen of the physical dagger: 120, 200, 250, 300 and 350 a second. The others by their share of the best. */
const DAMAGE: Curve = [
  [0, 0],
  [0.2, 0],
  [0.34, 1.4],
  [0.43, 3.3],
  [0.52, 5.2],
  [0.6, 5.6],
  [0.8, 6.8],
  [1, 7.9]
]
/** Invented: armour and evasion are asked for less than shield. */
const NOT_SHIELD = 1.1

function ofTotals({ kind, numbers, tops }: Priced): number {
  const share = (name: string): number => (tops[name] ? (numbers[name] ?? 0) / tops[name] : 0)
  if (tops.pdps) {
    const damage = (numbers.pdps ?? 0) + 0.6 * (numbers.edps ?? 0) + 0.8 * (numbers.cdps ?? 0)
    return along(DAMAGE, damage / tops.pdps)
  }
  if (!tops.es && !tops.ar && !tops.ev) {
    return 0
  }
  const defence = share('es') + NOT_SHIELD * (share('ar') + share('ev'))
  const curve = SHIELD[kind]
  return curve
    ? along(curve, defence * tops.es)
    : along(SHARED, defence) * (kind === 'focus' ? 0.4 : 1)
}

const isInTotals = ({ shape }: PricedLine, tops: Priced['tops']): boolean =>
  Boolean(tops.pdps || tops.es || tops.ar || tops.ev) && IN_TOTALS.test(shape)

function gainOf(line: PricedLine, kind: string): number {
  if (line.isRare) {
    const seen = SEEN_RARE.find(([one]) => one.test(line.shape))
    return seen?.[1] ?? RARE_CLASSES[Math.floor(drawnFrom(line.shape) * RARE_CLASSES.length)]
  }
  return (
    RULES.find(([one, , kinds]) => one.test(line.shape) && (kinds?.test(kind) ?? true))?.[1] ??
    OTHER
  )
}

/** Whether people look for it in this kind of piece. */
export const isWanted = (shape: string, kind: string, tops: Priced['tops']): boolean => {
  const line = { shape, quality: 1, made: 'explicit', isRare: false } as const
  return isInTotals(line, tops) || gainOf(line, kind) >= 0.9
}

/** Beside good lines, nobody looks at it. */
export const isWeak = (shape: string, kind: string, tops: Priced['tops']): boolean => {
  const line = { shape, quality: 1, made: 'explicit', isRare: false } as const
  return !isInTotals(line, tops) && gainOf(line, kind) <= 0.25
}

const GOOD_GAIN = 0.5
const GOOD_QUALITY = 0.75
/** Seen: the price jumps with the second and the third right line. */
const JUMP = 0.9
const LOG_MOST = Math.log(400 * 353.9)
/** Above this fewer can pay, and each line adds less. */
const LOG_BENDS = 8.5

function ofWaystone({ numbers }: Priced): number {
  const share = (name: string, most: number): number => Math.min(1.2, (numbers[name] ?? 0) / most)
  const tier = numbers.tier ?? 15
  const gives =
    2.6 * share('map_packsize', 45) ** 2 +
    2.6 * share('map_iir', 80) ** 2 +
    1.6 * share('map_rare_monsters', 60) ** 2 +
    1.2 * share('map_magic_monsters', 40) ** 2 +
    0.4 * share('map_bonus', 120) ** 2
  return tier >= 15 ? gives : (gives * tier) / 30
}

/** What makes the price, for the table. */
export type Reason = 'line' | 'combination' | 'total' | 'rare-line' | 'nothing'

export function fairPrice(piece: Priced): { readonly price: number; readonly why: Reason } {
  const { kind, rarity, isUnidentified, baseRank, itemLevel, socketsAbove, tops } = piece
  // Seen in four-pieces.json: body armours with one more ask the same. For a weapon it is invented.
  const sockets = (tops.pdps ? 0.45 : 0.05) * Math.max(0, socketsAbove)
  if (rarity === 'Normal' || isUnidentified) {
    const forCrafting = 1.35 * Math.max(0, socketsAbove)
    // Invented: who crafts wants the best base, at a level that gives every mod.
    const base = (baseRank > 0.85 ? 1.2 : 0) + (baseRank > 0.85 && itemLevel >= 82 ? 1.3 : 0)
    const log = isUnidentified ? base / 2 : base + forCrafting
    return {
      price: Math.exp(log),
      why: forCrafting > 0 && !isUnidentified ? 'combination' : 'nothing'
    }
  }
  const lines = piece.lines
    .filter((line) => !isInTotals(line, tops))
    .map((line) => {
      const gain = gainOf(line, kind)
      const isGood = gain >= GOOD_GAIN && line.quality >= GOOD_QUALITY
      return {
        ...line,
        isGood,
        gives: gain * line.quality ** 2 + (isGood && line.made === 'fractured' ? 0.4 : 0)
      }
    })
  const total = kind === 'waystone' ? ofWaystone(piece) : ofTotals(piece)
  const good = lines.filter(({ isGood }) => isGood).length
  const jump = JUMP * Math.max(0, good - 2)
  const best = Math.max(0, ...lines.map(({ gives }) => gives))
  // Invented: a unique is worth what its name is, and more the better its lines came.
  const name = rarity === 'Unique' ? 5 * drawnFrom(piece.name) : 0
  // Invented: with room for more, and a level that gives the best of it.
  const room =
    rarity === 'Magic' &&
    kind !== 'flask' &&
    kind !== 'charm' &&
    kind !== 'relic' &&
    good > 0 &&
    itemLevel >= 80
      ? 1
      : 0
  const sum = lines.reduce((all, { gives }) => all + gives, 0)
  const straight = total + sum + jump + sockets + name + room - (piece.isCorrupted ? 0.16 : 0)
  const log = straight > LOG_BENDS ? LOG_BENDS + 0.55 * (straight - LOG_BENDS) : straight
  const why: Reason =
    log < 1.2
      ? 'nothing'
      : total >= sum + jump
        ? 'total'
        : lines.some(({ isRare, gives }) => isRare && gives > 0.4 * log)
          ? 'rare-line'
          : good > 1 || best < 0.6 * (sum + jump)
            ? 'combination'
            : 'line'
  return { price: Math.exp(Math.min(LOG_MOST, Math.max(0, log))), why }
}
