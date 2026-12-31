import type { LevelingText } from './leveling-types'

/** Our words for what the modifiers of a guide's piece are about. Its own text never goes further. */
const KINDS: readonly (readonly [RegExp, string, string])[] = [
  [/movement speed/i, 'Velocidade de movimento', 'Movement speed'],
  [/to level of all .*skills/i, 'Nível das habilidades', 'Level of skills'],
  [/to spirit|increased spirit/i, 'Spirit', 'Spirit'],
  [/to maximum life|increased maximum life/i, 'Vida máxima', 'Maximum life'],
  [/maximum energy shield|increased energy shield/i, 'Escudo de energia', 'Energy shield'],
  [/all elemental resistances/i, 'Todas as resistências elementais', 'All elemental resistances'],
  [/to fire (?:and \w+ )?resistances?/i, 'Resistência a dano de fogo', 'Fire resistance'],
  [
    /to (?:\w+ and )?cold (?:and \w+ )?resistances?/i,
    'Resistência a dano de frio',
    'Cold resistance'
  ],
  [
    /to (?:\w+ and )?lightning resistances?/i,
    'Resistência a dano elétrico',
    'Lightning resistance'
  ],
  [/to chaos resistance/i, 'Resistência a dano de caos', 'Chaos resistance'],
  [/increased spell damage/i, 'Dano de feitiço', 'Spell damage'],
  [/increased (?:\w+ )?physical damage/i, 'Dano físico', 'Physical damage'],
  [
    /(?:adds|gain) .*(?:fire|cold|lightning|chaos|physical|extra).* damage/i,
    'Dano adicionado',
    'Added damage'
  ],
  [
    /increased (?:elemental|fire|cold|lightning|chaos) damage/i,
    'Dano do elemento',
    'Element damage'
  ],
  [/critical hit chance/i, 'Chance de acerto crítico', 'Critical hit chance'],
  [/critical damage/i, 'Dano crítico', 'Critical damage'],
  [/cast speed/i, 'Velocidade de conjuração', 'Cast speed'],
  [/attack speed/i, 'Velocidade de ataque', 'Attack speed'],
  [/to maximum mana|increased maximum mana/i, 'Mana máxima', 'Maximum mana'],
  [/mana regeneration/i, 'Regeneração de mana', 'Mana regeneration'],
  [/(?:to|increased) (?:maximum )?evasion/i, 'Evasão', 'Evasion'],
  [/(?:to|increased) armour/i, 'Armadura', 'Armour'],
  [/to (?:\w+ and )?(?:strength|dexterity|intelligence)|all attributes/i, 'Atributos', 'Attributes']
]
const MOST = 4

/** The whole closed list, for who writes what to look for. */
export const LOOK_FOR: readonly LevelingText[] = KINDS.map(([, pt, en]) => ({ pt, en }))

export function lookForOf(lines: readonly string[]): readonly LevelingText[] {
  return KINDS.filter(([kind]) => lines.some((line) => kind.test(line)))
    .slice(0, MOST)
    .map(([, pt, en]) => ({ pt, en }))
}
