// What the invented builds of the monk ask for: a dagger and a staff, late in the game.
import type { Poe2Build, Poe2BuildItem, Poe2ItemRarity } from '../../../../shared/poe2/build'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'

const asked = (
  id: string,
  base: string,
  rarity: Poe2ItemRarity,
  name: string,
  lines: readonly string[]
): Poe2BuildItem => ({
  id,
  name,
  base,
  rarity,
  itemLevel: 80,
  levelReq: 65,
  quality: 20,
  corrupted: false,
  enchantLines: [],
  runeLines: [],
  implicitLines: [],
  explicitLines: lines,
  lines
})

export const GOAL: Record<string, Poe2BuildItem> = {
  'Weapon 1': asked('1', 'Cinquedea', 'RARE', 'Viper Needle', [
    'Adds 41 to 78 Physical Damage',
    '+4.1% to Critical Hit Chance',
    '16% increased Attack Speed'
  ]),
  'Weapon 1 Swap': asked('2', 'Sinister Quarterstaff', 'RARE', 'Storm Branch', [
    'Adds 12 to 204 Lightning Damage',
    '+5 to Level of all Melee Skills',
    '14% increased Attack Speed'
  ]),
  Helmet: asked('3', 'Jade Tiara', 'RARE', 'Crow Visage', [
    '+92 to maximum Life',
    '+41% to Cold Resistance'
  ]),
  'Body Armour': asked('4', "Pilgrim's Vestments", 'UNIQUE', 'Quiet Ember', [
    '+120 to maximum Life',
    '+30% to all Elemental Resistances'
  ]),
  Gloves: asked('5', 'Adorned Gloves', 'RARE', 'Gale Grip', ['+38% to Fire Resistance']),
  Boots: asked('6', 'Elaborate Sandals', 'RARE', 'Drift Stride', ['35% increased Movement Speed']),
  Belt: asked('7', 'Fine Belt', 'RARE', 'Knot Cord', ['+101 to maximum Life']),
  Amulet: asked('8', 'Solar Amulet', 'RARE', 'Dawn Charm', ['+3 to Level of all Melee Skills']),
  'Ring 1': asked('9', 'Sapphire Ring', 'RARE', 'Pale Loop', ['+45% to Cold Resistance']),
  'Ring 2': asked('10', 'Topaz Ring', 'RARE', 'Sky Band', ['+45% to Lightning Resistance']),
  'Flask 1': asked('11', 'Greater Life Flask', 'MAGIC', 'Greater Life Flask', []),
  'Flask 2': asked('12', 'Greater Mana Flask', 'MAGIC', 'Greater Mana Flask', []),
  'Charm 1': asked('13', 'Thawing Charm', 'NORMAL', 'Thawing Charm', [])
}

const [items] = PRETEND_BUILD.sets.items
export const MONK: Poe2Build = {
  ...PRETEND_BUILD,
  source: { kind: 'file', importedAt: '2026-01-01T00:00:00Z', fileName: 'Pretend Invoker.xml' },
  character: { ...PRETEND_BUILD.character, className: 'Monk', ascendancy: 'Invoker', level: 92 },
  sets: {
    ...PRETEND_BUILD.sets,
    items: [{ ...items!, title: 'Endgame', slots: GOAL }],
    activeSkillSetId: '5',
    activeTreeIndex: 5
  }
}

/** A piece for each stage of the build, as those of the guides have. */
export const MONK_IN_PHASES: Poe2Build = {
  ...MONK,
  sets: {
    ...MONK.sets,
    items: ['Campaign, acts 1 to 3', 'Campaign, acts 4 to 6', 'Early maps', 'Endgame'].map(
      (title, index) => ({ ...items!, id: String(index + 1), title, slots: GOAL })
    ),
    activeItemSetId: '4'
  }
}

const note = (about: string, text: string) =>
  ({ about, text, kind: 'item', from: 1, to: 100, trust: 'untrusted-third-party' }) as const
const NOTHING = { points: 0, gems: 0, items: 0 }
/** As the game's planner has it: three uniques by their names, and the author's words for the rest. */
export const MONK_PLANNED: Poe2Build = {
  ...MONK,
  source: {
    kind: 'planner',
    importedAt: '2026-01-01T00:00:00Z',
    fileName: 'Pretend Invoker.build',
    plan: {
      points: [],
      starts: [],
      notes: [
        note(
          'Weapon 1',
          'Rare Dagger\nHigh Physical Damage\n+4% to Critical Hit Chance\nAttack Speed'
        ),
        note(
          'Weapon 1 Swap',
          'Rare Quarterstaff\nLightning Damage\n+5 to Level of all Melee Skills'
        ),
        note('Helmet', 'Evasion and Energy Shield\n+90 to maximum Life\nCold Resistance'),
        note('Gloves', 'Attack Speed first, then the resistances you still lack.'),
        note('Boots', 'Rare Boots\n30% increased Movement Speed\n+80 to maximum Life'),
        note('Amulet', 'Solar Amulet\n+3 to Level of all Melee Skills'),
        note('Ring 1', 'Rare Ring\nLightning Resistance\nMana'),
        note('Flask 1', 'The best one of your level.')
      ],
      unknown: NOTHING,
      leftOut: NOTHING,
      apart: 0,
      attributesUnsaid: 0,
      classKnown: true,
      ascendancy: 'known'
    }
  },
  sets: {
    ...MONK.sets,
    items: [
      {
        ...items!,
        title: 'Level 68-100',
        slots: {
          'Body Armour': GOAL['Body Armour']!,
          Belt: asked('7', 'Fine Belt', 'UNIQUE', 'Tide Knot', []),
          'Charm 1': asked('13', 'Thawing Charm', 'UNIQUE', 'Last Ember', [])
        }
      }
    ]
  }
}

export const MACE_AND_SHIELD_ASKED: Poe2Build = {
  ...MONK,
  sets: {
    ...MONK.sets,
    items: [
      {
        ...items!,
        title: 'Endgame',
        slots: {
          ...GOAL,
          'Weapon 1 Swap': asked('2', 'Bandit Mace', 'RARE', 'Storm Crack', []),
          'Weapon 2 Swap': asked('14', 'Aged Tower Shield', 'RARE', 'Storm Ward', [])
        }
      }
    ]
  }
}
