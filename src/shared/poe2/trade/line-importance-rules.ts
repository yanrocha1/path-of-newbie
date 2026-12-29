import { HELD } from './line-importance-held'
import {
  ALONE,
  STRONG,
  BESIDE,
  SMALL,
  LITTLE,
  NOTHING,
  on,
  any,
  type WeightRule
} from './line-importance-scale'
import { JEWELS, UNWORN_RULES } from './line-importance-unworn'

const WORN = [
  on(['amulet'])(6.5, /^# to level of all skills$/, 1),
  on(['amulet'])(5, /^# to level of all \w+(?: \w+)? skills$/, 3),
  on(['helmet'])(5, /^# to level of all minion skills$/, 2),
  on(['gloves'])(5, /^# to level of all \w+ skills$/, 2),
  on(['quiver'])(5, /^# to level of all projectile skills$/, 1),
  on(['amulet', 'body'])(5, /^# to spirit$/, 50),
  on(['amulet', 'body'])(STRONG, /^#% increased maximum life$/),
  on(['amulet'])(3, /^#% increased maximum energy shield$/),
  on(['amulet'])(BESIDE, /^#% increased (?:armour|evasion rating|maximum mana)$/),
  on(['amulet'])(3, /^#% to quality of all skills$/),
  on(['amulet'])(2, /^#% of damage taken recouped as (?:life|mana)$/),
  on(['amulet'])(STRONG, /^#% increased global armour, evasion and energy shield$/),
  // Ads with it ask for some twenty times what the same ring asks without it.
  on(['ring', 'amulet', 'belt', 'dagger', 'body'])(
    5,
    /^remnants you create have #% increased effect$/
  ),
  // Near its best, and with two resistances beside it, it still asked for almost nothing.
  on(['ring', 'body'])(SMALL, /^#% increased (?:fire|cold|lightning|chaos) damage$/),
  on(['ring', 'amulet', 'body'])(3, /^#% increased (?:cast|skill) speed$/),
  on(['ring', 'gloves', 'quiver', 'body'])(BESIDE, /^adds # to # \w+ damage to attacks$/),
  on(['boots'])(ALONE, /^#% increased movement speed$/, 35),
  on(['boots'])(BESIDE, /^#% increased movement speed while sprinting$/),
  on(['gloves'])(STRONG, /^#% increased attack speed$/),
  on(['quiver'])(3, /^#% increased attack speed$/),
  on(['gloves', 'helmet', 'amulet'])(BESIDE, /^#% increased critical (?:hit chance|damage bonus)$/),
  on(['quiver'])(
    BESIDE,
    /^#% increased critical (?:hit chance|damage bonus) for attacks?(?: damage)?$/
  ),
  on(['quiver'])(STRONG, /^bow attacks have .*additional projectiles?$/),
  on(['quiver'])(3, /^#% increased damage with bow skills$/),
  on(['quiver'])(BESIDE, /^#% surpassing chance to pierce a target$/),
  on(['quiver'])(SMALL, /^#% increased projectile speed$/),
  on(['shield', 'buckler'])(5, /^#% to all maximum resistances$/, 1),
  on(['shield', 'buckler'])(STRONG, /^#% to (?:all )?maximum (?:\w+ )?resistances?$/, 2),
  on(['shield', 'buckler'])(2, /^#% increased block chance$/),
  on(['shield', 'buckler'])(1.5, /^#% additional physical damage reduction$/),
  on(['belt'])(BESIDE, /^flasks gain # charges per second$/),
  on(['belt'])(1, /^#% (?:increased|reduced) flask (?:charges|life|mana) /),
  on(['belt'])(0.6, /^#% (?:increased|reduced) charm /)
]

/** The total that the piece shows makes the price, and the search asks for it apart from these. */
const DEFENCES = [
  any(3, /^#% increased (?:armour|evasion(?: rating)?|energy shield)(?:(?:,| and) .+)?$/, 100),
  any(3, /^# to maximum energy shield$/, 90),
  any(2, /^# to (?:armour|evasion rating)$/),
  any(1.5, /^#% (?:increased energy shield recharge rate|faster start of energy shield recharge)$/),
  any(1.5, /^#% of armour also applies to elemental damage$/),
  any(1.5, /^gain deflection rating equal to #% of evasion rating$/)
]

/** Of the special sets, only what is known to pay little: with no rule here, one of them weighs a lot. */
const SETS = [
  // The vial that gives these to a belt is the dearest of them all.
  any(
    5.5,
    /^(?:legacy of #|# charm slots?|#% increased bonuses gained from (?:left|right) equipped ring)$/
  ),
  any(5, /^#% to all maximum (?:\w+ )?resistances$/, 2),
  any(5, /^#% increased spirit reservation efficiency$/),
  any(LITTLE, /^#% reduced (?:poison|ignite) duration on you$/),
  any(
    LITTLE,
    /^(?:#% to thorns critical hit chance|# to # fire thorns damage per # maximum life)$/
  ),
  any(LITTLE, /^your heavy stun buildup empties #% faster$/),
  any(
    LITTLE,
    /^#% increased (?:parried debuff (?:duration|magnitude)|glory generation|presence area of effect|immobilisation buildup)$/
  ),
  any(
    LITTLE,
    /^#% increased (?:mana regeneration rate while stationary|life regeneration rate while moving|life regeneration rate during effect of any life flask)$/
  ),
  any(LITTLE, /^#% increased amount of (?:life|mana) leeched$/),
  any(LITTLE, /^# mana gained when you block$/),
  any(LITTLE, /^#% (?:reduced|increased) (?:attack speed|totem placement speed)$/),
  any(LITTLE, /^equipment and skill gems have #% reduced attribute requirements$/),
  any(LITTLE, /^gain #% of maximum mana as armour$/),
  any(
    SMALL,
    /^(?:#% increased quantity of gold dropped by slain enemies|#% increased flask effect duration)$/
  )
]

/** An essence gives these. */
const ESSENCES = [
  any(3, /^#% increased (?:maximum mana|strength, dexterity or intelligence)$/),
  any(3, /^#% increased effect of socketed augment items$/),
  any(3, /^on corruption, item gains two enchantments$/),
  any(3, /^#% to maximum quality$/),
  any(BESIDE, /^#% chance to gain onslaught on killing hits with this weapon$/),
  any(BESIDE, /^#% of physical damage from hits taken as chaos damage$/),
  any(SMALL, /^#% of (?:fire|cold|lightning) damage taken recouped as life$/),
  any(1, /^# to strength, dexterity or intelligence$/)
]

const COMMON = [
  any(STRONG, /^# to level of all /, 3),
  any(STRONG, /^# to spirit$/, 50),
  any(3, /^# to maximum life$/, 120),
  any(BESIDE, /^#% to (?:fire|cold|lightning) resistance$/),
  any(3, /^#% to all elemental resistances$/),
  any(BESIDE, /^#% to chaos resistance$/),
  any(BESIDE, /^#% to \w+ and \w+ resistances$/),
  any(3, /^#% increased rarity of items found$/, 40),
  any(1.5, /^# to all attributes$/),
  any(1, /^# to (?:strength|dexterity|intelligence)(?: and \w+)?$/),
  any(1.5, /^# to maximum mana$/),
  any(1, /^#% increased mana regeneration rate$/),
  any(0.5, /^# life regeneration per second$/),
  any(0.4, /^# to accuracy rating$/),
  any(LITTLE, /^leech #% of physical attack damage as (?:life|mana)$/),
  any(BESIDE, /^#% increased spell damage$/),
  any(1, /^hits against you have #% reduced critical damage bonus$/),
  any(
    0.6,
    /^#% reduced (?:duration of bleeding|(?:poison|ignite|shock|chill|freeze) duration) on you$/
  ),
  any(NOTHING, /^#% increased light radius$/),
  any(NOTHING, /^#% reduced attribute requirements$/),
  any(NOTHING, /^# to stun threshold$/),
  any(NOTHING, /^causes #% increased stun buildup$/),
  any(NOTHING, /thorns damage$/),
  any(NOTHING, /^(?:gain|grants) # (?:life|mana) per enemy (?:killed|hit)/)
]

/** The first that says something of the line is the one that counts. */
export const WEIGHT_RULES: readonly WeightRule[] = [
  ...UNWORN_RULES,
  ...HELD,
  ...WORN,
  ...JEWELS,
  ...DEFENCES,
  ...COMMON,
  ...ESSENCES,
  ...SETS
]
