/** How much people pay for a line: its weight, and the value from which it is as good as it gets. A rough
 *  order, only to choose what to search by; it never becomes a price. */
const WORTH: readonly (readonly [line: RegExp, weight: number, top: number])[] = [
  [/^#% increased movement speed$/, 5, 35],
  [/^# to level of all .*skills$/, 6, 3],
  [/^# to spirit$/, 4, 50],
  [/^gain #% of (?:elemental )?damage as extra /, 3.5, 25],
  [/^#% to (?:all )?maximum \w+ resistances?$/, 4, 2],
  [/^# to maximum life$/, 3, 120],
  [/^#% increased rarity of items found$/, 3, 40],
  [/^#% increased (?:attack|cast|attack and cast|skill) speed(?: \(local\))?$/, 3, 20],
  [/^# to maximum energy shield(?: \(local\))?$/, 2.5, 80],
  [/^#% increased maximum energy shield$/, 2.5, 45],
  [/^#% increased critical (?:hit chance|damage bonus)/, 2.5, 35],
  [/^#% to critical hit chance/, 2.5, 4],
  [/^#% increased spell damage$/, 2.5, 100],
  [/^#% increased elemental damage with attacks$/, 2.5, 90],
  [/^adds # to # \w+ damage/, 2.5, 25],
  [/^#% to chaos resistance$/, 2, 23],
  [/^#% increased (?:armour|evasion|energy shield).*\(local\)$/, 2, 100],
  [/^#% increased armour(?:,| and) /, 2, 100],
  [/^#% increased evasion and energy shield$/, 2, 100],
  [
    /^#% increased (?:fire|cold|lightning|chaos|physical|elemental|spell physical) damage$/,
    1.8,
    90
  ],
  [/^# to all attributes$/, 1.5, 24],
  [/^# to maximum mana$/, 1.2, 150],
  [/^# to (?:strength|dexterity|intelligence)$/, 1, 33],
  [/^# to accuracy rating/, 1, 450],
  [/^#% increased mana regeneration rate$/, 1, 60],
  // Of a tablet.
  [/^#% increased quantity of items found in map$/, 3, 1],
  [/(?:^#% increased pack size in map|^breaches in map have #% increased pack size)$/, 3, 1],
  [/^#% increased rarity of items found in map$/, 2.5, 1],
  [/^ritual favours in map have #% increased chance to be omens$/, 2.5, 1],
  [
    /^#% increased (?:quantity of (?:waystones|breach splinters|expedition (?:logbooks|artifacts)|hiveblood|wombgifts)|stack size of simulacrum splinters|chance for desecrated currency) .*in map$/,
    2,
    1
  ],
  [/^#% increased (?:number of (?:magic|rare) |effect of expedition remnants).*in map$/, 2, 1],
  [/(?:additional rare monster|surpassing chance to have an additional modifier)/, 2, 1],
  [/(?:light radius|attribute requirements|thorns|stun threshold|flask|charm)/, 0.2, 1]
]
const UNKNOWN = 0.8
/** What a weapon's damage per second already counts. */
const IN_DAMAGE =
  /^(?:adds # to # (?:physical|fire|cold|lightning|chaos) damage|#% increased (?:physical damage|attack speed(?: \(local\))?))$/

/** What the armour, evasion and energy shield that a piece shows already count. */
const IN_DEFENCES =
  /^(?:# to (?:armour|evasion rating|maximum energy shield)|#% increased (?:armour|evasion(?: rating)?|energy shield|armour and evasion|(?:armour|evasion|armour, evasion) and energy shield))$/

export const isInDamage = (shape: string): boolean => IN_DAMAGE.test(shape)
/** It is in the damage too, and people still pay for the speed by itself. */
const SPEED = /^#% increased attack speed(?: \(local\))?$/
export const isOnlyInDamage = (shape: string): boolean => isInDamage(shape) && !SPEED.test(shape)
export const isInDefences = (shape: string): boolean => IN_DEFENCES.test(shape)

export function lineWorth(shape: string, value: number): number {
  const known = WORTH.find(([line]) => line.test(shape))
  return known ? known[1] * Math.min(1, Math.abs(value) / known[2]) : UNKNOWN
}
