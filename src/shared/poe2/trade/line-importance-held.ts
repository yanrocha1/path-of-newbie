import {
  ALONE,
  STRONG,
  BESIDE,
  SMALL,
  LITTLE,
  HITS,
  CASTS,
  SCEPTRE,
  on,
  any,
  type WeightRule
} from './line-importance-scale'

/** Seen in ads beside +2 levels and speed: the skill it triggers makes the price, not the word. */
const TRIGGERS = [
  any(6.5, /^trigger engulf in darkness on hit with chaos skills$/),
  any(LITTLE, /^trigger impaling blade when /),
  any(LITTLE, /^trigger toxic pustule when /)
]

const WEAPONS = [
  on(HITS)(ALONE, /^# to level of all attack skills$/, 3),
  on(HITS)(5.5, /^# to level of all (?:melee|projectile|trap) skills$/, 4),
  // It comes only when another line is turned into it, and the same dagger with it asks for much more.
  on(HITS)(5, /^adds # to # chaos damage$/, 40),
  on(HITS)(STRONG, /^#% increased attack speed$/),
  on(HITS)(STRONG, /^#% increased physical damage$/, 155),
  on(HITS)(3, /^adds # to # physical damage$/),
  on(HITS)(BESIDE, /^adds # to # (?:fire|cold|lightning) damage$/),
  on(HITS)(3, /^gain #% of damage as extra /),
  on(HITS)(3, /^#% increased elemental damage with attacks$/),
  on(HITS)(3, /^#% increased critical hit chance$/),
  on(HITS)(3, /^#% to critical (?:hit chance|damage bonus)$/),
  on(HITS)(STRONG, /^(?:bow attacks have|bow attacks fire) .*additional (?:projectile|arrow)s?$/),
  on(HITS)(STRONG, /^loads (?:an|#) additional bolts?$/),
  on(HITS)(3, /^grenade skills /),
  on(HITS)(0.4, /^# to accuracy rating$/),
  on(HITS)(LITTLE, /^leeches #% of physical damage as (?:life|mana)$/),
  on(HITS)(BESIDE, /^#% increased magnitude of damaging ailments you inflict$/),
  on(HITS)(BESIDE, /^# to (?:maximum (?:rage|darkness)|trap limit|shade limit)$/),
  on(HITS)(BESIDE, /^#% chance when you gain an? \w+ charge to gain an additional /),
  on(HITS)(BESIDE, /^#% surpassing chance for slam skills .*aftershock$/),
  on(HITS)(BESIDE, /^warcries empower an additional attack$/),
  on(HITS)(BESIDE, /^skills which create fissures /),
  on(HITS)(BESIDE, /^#% increased bonuses gained from shapeshifting forms$/),
  on(HITS)(2, /^#% reduced movement speed penalty from using skills while moving$/),
  on(HITS)(SMALL, /^break #% increased armour$/),
  on(HITS)(SMALL, /^generate # glory /),
  on(HITS)(SMALL, /^#% increased cooldown recovery rate for /)
]

const FISHING = [on(['fishingRod'])(STRONG, /(?:fish|lure|hook)/)]

const SPELLS = [
  on(CASTS)(ALONE, /^# to level of all spell skills$/, 3),
  on(CASTS)(5.5, /^# to level of all \w+ spell skills$/, 5),
  on(CASTS)(STRONG, /^#% (?:more|increased) spell damage$/),
  on(CASTS)(STRONG, /^gain #% of damage as extra /),
  on(CASTS)(STRONG, /^#% increased cast speed$/),
  on(CASTS)(3, /^#% increased critical hit chance for spells$/),
  on(CASTS)(3, /^#% increased critical spell damage bonus$/),
  on(CASTS)(3, /^#% chance for spell skills to fire # additional projectiles$/),
  on(CASTS)(3, /^# to maximum number of elemental infusions$/),
  on(CASTS)(
    BESIDE,
    /^#% increased (?:curse magnitudes|withered magnitude|exposure effect|decay inflicted)$/
  ),
  on(CASTS)(BESIDE, /^#% increased (?:fire|cold|lightning|chaos|elemental|spell physical) damage$/),
  on(CASTS)(BESIDE, /^#% chance when you gain a power charge /),
  on(CASTS)(2, /^#% increased mana cost efficiency$/),
  on(CASTS)(SMALL, /^#% increased (?:flammability magnitude|freeze buildup|chance to shock)$/)
]

const ALLIES = [
  on(SCEPTRE)(ALONE, /^#% increased spirit$/),
  on(SCEPTRE)(ALONE, /^# to level of all minion skills$/, 3),
  on(SCEPTRE)(STRONG, /^aura skills have #% increased magnitudes$/),
  on(SCEPTRE)(3, /^allies in your presence deal #% increased damage$/),
  on(SCEPTRE)(3, /^allies in your presence have #% increased (?:attack|cast) speed$/),
  on(SCEPTRE)(BESIDE, /^allies in your presence have #% increased critical /),
  on(SCEPTRE)(BESIDE, /^allies in your presence deal # to # added attack /),
  on(SCEPTRE)(BESIDE, /^minions have #% increased maximum life$/),
  on(SCEPTRE)(2, /^allies in your presence have #% to all elemental resistances$/),
  on(SCEPTRE)(
    SMALL,
    /^allies in your presence (?:regenerate # life per second|have # to accuracy rating)$/
  ),
  on(SCEPTRE)(SMALL, /^#% increased presence area of effect$/)
]

export const HELD: readonly WeightRule[] = [
  ...FISHING,
  ...TRIGGERS,
  ...WEAPONS,
  ...SPELLS,
  ...ALLIES
]
