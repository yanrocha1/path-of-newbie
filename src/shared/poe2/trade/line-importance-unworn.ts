import {
  ALONE,
  STRONG,
  BESIDE,
  SMALL,
  NOTHING,
  JEWEL,
  FLASKS,
  CHARM,
  OF_MAPS,
  TABLET,
  RELIC,
  on,
  type WeightRule
} from './line-importance-scale'

export const JEWELS = [
  on(JEWEL)(STRONG, /^#% increased maximum energy shield$/),
  on(JEWEL)(3, /^herald skills deal #% increased damage$/),
  on(JEWEL)(3, /^#% increased (?:attack|cast|skill|movement) speed$/),
  on(JEWEL)(3, /^#% increased critical (?:hit chance|damage bonus|spell damage bonus)/),
  on(JEWEL)(STRONG, /^gain #% of damage as extra /),
  on(JEWEL)(
    STRONG,
    /^#% increased (?:energy shield|armour|evasion rating) from equipped body armour$/
  ),
  on(JEWEL)(STRONG, /^#% to (?:all )?maximum (?:\w+ )?resistances?$/, 1),
  on(JEWEL)(
    3,
    /^#% increased (?:effect of (?:small|notable) passive skills in radius|area of effect|cooldown recovery rate|maximum (?:life|mana))$/
  ),
  on(JEWEL)(3, /^(?:upgrades radius to |#% increased bonuses gained from equipped quiver$)/),
  on(JEWEL)(3, /^projectiles have #% chance (?:to chain|for an additional) /),
  on(JEWEL)(
    3,
    /^#% increased (?:curse magnitudes|withered magnitude|magnitude of |effect of your mark skills|ignite magnitude|skill effect duration|impale magnitude|exposure effect)/
  ),
  on(JEWEL)(
    3,
    /^(?:#% of damage is taken from mana before life|# to maximum rage|gain # rage on melee hit|meta skills gain #% increased energy)$/
  ),
  on(JEWEL)(
    3,
    /^(?:damage penetrates|damaging ailments deal damage #% faster|recover #% of maximum|#% of damage taken recouped)/
  ),
  on(JEWEL)(BESIDE, /^minions (?:deal|have|revive|gain|regenerate) /),
  on(JEWEL)(1, /^#% increased (?:accuracy rating|minion accuracy rating)/),
  on(JEWEL)(
    0.6,
    /^(?:#% increased (?:\w+ )?(?:stun|knockback|flask|charm|life flask|mana flask|life recovery from|mana recovery from|blind|pin|parr(?:y|ied)|glory|weapon swap|crossbow reload|elemental ailment threshold|freeze threshold|thorns|totem (?:life|placement)|armour break|light)|add #% of maximum energy shield to your )/
  ),
  on(JEWEL)(
    BESIDE,
    /^(?:#% increased|#% surpassing|#% chance|#% faster|#% reduced|#% of|# to|gain|recover|regenerate|break|you can apply|\w+(?: \w+)? skills (?:have|deal)|triggered spells|empowered attacks|debuffs|companions|hazards|shades|sand disks|charms|offerings|conquered|herald|aura) .*#?/
  )
]

const BOTTLES = [
  on(FLASKS)(
    2,
    /^#% (?:increased (?:amount recovered|recovery rate|charges gained|charges)|chance to gain a charge )/
  ),
  on(FLASKS)(2, /^gains # charges per second$/),
  on(FLASKS)(2, /^instant recovery/),
  on(FLASKS)(SMALL, /./),
  on(CHARM)(2, /^(?:#% increased (?:duration|charges gained)|gains # charges per second)/),
  on(CHARM)(SMALL, /./)
]

const TO_MAPS = [
  // Those that make more of everything else, and the named ones people look for.
  on(OF_MAPS)(ALONE, /^map has # additional random modifier/),
  on(OF_MAPS)(ALONE, /(?:four additional abysses|three additional breaches)$/),
  on(OF_MAPS)(ALONE, /additional verisium remnant$/),
  on(OF_MAPS)(ALONE, /rerolling favours an additional time$/),
  on(OF_MAPS)(ALONE, /^unstable breaches in map spawn an additional rare monster /),
  on(OF_MAPS)(STRONG, /(?:number of|additional) rare (?:monster|expedition)/),
  on(OF_MAPS)(STRONG, /^rare monsters in map have .*additional modifier$/),
  on(OF_MAPS)(
    STRONG,
    /increased (?:pack size|quantity of items found in map|stack size of simulacrum)/
  ),
  on(OF_MAPS)(STRONG, /(?:chance to be omens|desecrated currency)/),
  on(OF_MAPS)(
    3,
    /increased (?:rarity of items|quantity of|monster rarity|magic monsters|effect(?:iveness)? of|effectiveness)/
  ),
  on(['waystone'])(
    NOTHING,
    /^(?:monsters?|players|natural rare|unique monsters|area has patches|#% increased monster |#% more monster|#% monster |#% less effect of curses)\b/
  ),
  on(OF_MAPS)(BESIDE, /^#% increased (?:experience gain|gold found) /),
  on(TABLET)(
    0.4,
    /(?:explosive (?:placement range|radius|area of effect)|also counts as a |fog in \w+ dissipates|costs #% increased tribute)/
  )
]

/** They multiply each other and whatever the mechanic of the map gives. */
export const isOfAllTheMap = (shape: string): boolean =>
  /^#% increased (?:pack size|quantity of items found|rarity of items found) in map$/.test(shape)

const TRIAL = [
  on(RELIC)(5, /^#% to (?:maximum )?honour resistance$/),
  on(RELIC)(STRONG, /^#% increased maximum honour$/),
  on(RELIC)(
    3,
    /^(?:#% increased (?:movement speed|quantity of (?:relics|keys)|honour restored)|the merchant has|#% chance to avoid gaining an affliction)/
  ),
  on(RELIC)(BESIDE, /^(?:monsters|bosses|rare monsters|traps) (?:deal|take) #% increased damage$/),
  on(RELIC)(
    BESIDE,
    /^(?:restore # honour|gain # sacred water|fountains have|monsters have #% chance to drop|when you gain a key)/
  ),
  on(RELIC)(
    SMALL,
    /^(?:#% increased (?:armour|evasion|maximum (?:life|energy shield)|merchant)|#% to all |hits against you|#% additional physical)/
  )
]

export const UNWORN_RULES: readonly WeightRule[] = [...TO_MAPS, ...TRIAL, ...BOTTLES]
