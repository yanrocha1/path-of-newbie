// Invented builds for the pictures of the right side: names of the game, nobody's character.
import type {
  Poe2Build,
  Poe2BuildItem,
  Poe2Gem,
  Poe2SkillGroup
} from '../../../../shared/poe2/build'
import type {
  Poe2CalculatedStats,
  Poe2CheckUp,
  Poe2CheckUpFinding
} from '../../../../shared/poe2/engine'

type Written = Partial<Omit<Poe2BuildItem, 'name' | 'base'>>

function piece(name: string, base: string, more: Written = {}): Poe2BuildItem {
  const { runeLines = [], implicitLines = [], explicitLines = [], enchantLines = [] } = more
  return {
    id: name,
    name,
    base,
    rarity: 'RARE',
    itemLevel: 78,
    levelReq: 65,
    quality: 20,
    corrupted: false,
    ...more,
    enchantLines,
    runeLines,
    implicitLines,
    explicitLines,
    lines: [...enchantLines, ...runeLines, ...implicitLines, ...explicitLines]
  }
}

const WAND = piece('Grim Whisper', 'Attuned Wand', {
  implicitLines: ['Grants Skill: Level 14 Mana Drain'],
  explicitLines: [
    '94% increased Chaos Damage',
    'Gain 21% of Damage as Extra Cold Damage',
    '+4 to Level of all Chaos Spell Skills',
    '28% increased Cast Speed',
    '+112 to maximum Mana'
  ]
})
const FOCUS = piece('Doom Eye', 'Oracular Focus', {
  runeLines: ['+14% to Lightning Resistance'],
  explicitLines: ['+74 to maximum Energy Shield', '+31% to Fire Resistance', '+22 to Intelligence']
})
const HELMET = piece('Viper Crown', 'Magus Tiara', {
  runeLines: ['+12% to Cold Resistance', '+18 to maximum Life'],
  explicitLines: [
    '+88 to maximum Energy Shield',
    '71% increased Energy Shield',
    '+2 to Level of all Minion Skills',
    '+33% to Lightning Resistance'
  ]
})
const BODY = piece('Tabula Rasa', 'Garment', {
  rarity: 'UNIQUE',
  itemLevel: 12,
  quality: null,
  explicitLines: ['Item has no level requirement and Energy Shield']
})
const GLOVES = piece('Sorrow Grip', 'Adorned Gloves', {
  explicitLines: ['+61 to maximum Life', '+24% to Cold Resistance', '+16% to Chaos Resistance']
})
const BOOTS = piece('Dusk Tread', 'Elaborate Sandals', {
  explicitLines: ['30% increased Movement Speed', '+72 to maximum Life', '+29% to Fire Resistance']
})
const BELT = piece('Heavy Belt of the Bear', 'Heavy Belt', {
  rarity: 'MAGIC',
  implicitLines: ['Has 3 Charm Slots'],
  explicitLines: ['+27 to Strength']
})
const AMULET = piece('Empyrean Locket', 'Solar Amulet', {
  enchantLines: ['Allocates Lucidity'],
  implicitLines: ['+13 to Spirit'],
  explicitLines: ['+3 to Level of all Chaos Spell Skills', '+41 to Intelligence']
})
const RING = piece('Doom Loop', 'Sapphire Ring', {
  implicitLines: ['+28% to Cold Resistance'],
  explicitLines: ['+55 to maximum Life', '+19% to Fire Resistance', '+38 to maximum Mana']
})
const OTHER_RING = piece('Kraken Knot', 'Prismatic Ring', {
  implicitLines: ['+9% to all Elemental Resistances'],
  explicitLines: ['+64 to maximum Life', '+17% to Chaos Resistance']
})
const small = (base: string, line: string): Poe2BuildItem =>
  piece(base, base, { rarity: 'MAGIC', quality: null, explicitLines: [line] })

const FULL = {
  'Weapon 1': WAND,
  'Weapon 2': FOCUS,
  Helmet: HELMET,
  'Body Armour': BODY,
  Gloves: GLOVES,
  Boots: BOOTS,
  Belt: BELT,
  Amulet: AMULET,
  'Ring 1': RING,
  'Ring 2': OTHER_RING,
  'Flask 1': small('Ultimate Life Flask', '68% increased Recovery rate'),
  'Flask 2': small('Ultimate Mana Flask', '51% increased Charges gained'),
  'Charm 1': small('Thawing Charm', '24% increased Duration'),
  'Charm 2': small('Ruby Charm', '18% increased Duration'),
  'Charm 3': small('Stone Charm', '20% reduced Charges used')
}
const { 'Weapon 2': _focus, 'Ring 2': _ring, Amulet: _amulet, ...rest } = FULL
const HOLES = Object.fromEntries(Object.entries(rest).filter(([slot]) => slot !== 'Charm 3'))

const gem = (name: string, level: number, isSupport: boolean, quality = 0): Poe2Gem => ({
  name,
  level,
  quality,
  enabled: true,
  isSupport,
  count: 1,
  gemId: name,
  skillId: name,
  variantId: name
})
function group(
  index: number,
  name: string,
  level: number,
  supports: readonly string[],
  enabled = true
): Poe2SkillGroup {
  const activeGems = [gem(name, level, false, index * 4)]
  const supportGems = supports.map((support) => gem(support, 1, true))
  return {
    index,
    label: '',
    slot: null,
    enabled,
    includeInFullDps: false,
    mainActiveSkill: 1,
    gems: [...activeGems, ...supportGems],
    activeGems,
    supportGems
  }
}
const GROUPS = [
  group(1, 'Essence Drain', 19, [
    'Controlled Destruction',
    'Chaos Attunement',
    'Rapid Casting II',
    'Swift Affliction III',
    'Considered Casting'
  ]),
  group(2, 'Contagion', 18, ['Magnified Area II', 'Prolonged Duration II', 'Unleash']),
  group(3, 'Despair', 17, ['Heightened Curse', 'Rapid Casting II']),
  group(4, 'Leap Slam', 12, ['Momentum', 'Fist of War I']),
  group(5, 'Withering Presence', 16, []),
  group(6, 'Lightning Arrow', 9, ['Scattershot', 'Martial Tempo I'], false),
  group(7, 'Convalescence', 14, ['Second Wind III'])
]

const STAGES = ['Level 28', 'Level 52', 'Level 74', 'Endgame'] as const

export function madeUpBuild(nodes: readonly number[], holes: boolean): Poe2Build {
  const slots = holes ? HOLES : FULL
  const ids = STAGES.map((title, place) => ({ id: String(place + 1), title }))
  return {
    schemaVersion: 1,
    character: {
      className: 'Witch',
      ascendancy: 'Lich',
      level: 91,
      mainSocketGroup: 1,
      targetVersion: '0_1'
    },
    source: {
      kind: 'file',
      importedAt: '2026-12-20T12:00:00.000Z',
      fileName: 'Bruxa_do_Brejo.xml'
    },
    sets: {
      items: ids.map((set) => ({
        ...set,
        weaponSet: 1,
        slots,
        jewelSockets: {},
        runes: { 'Helmet Rune #1': 'Glacial Rune', 'Helmet Rune #2': 'Body Rune' }
      })),
      activeItemSetId: '4',
      skills: ids.map((set) => ({ ...set, groups: GROUPS })),
      activeSkillSetId: '4',
      trees: ids.map(({ title }, place) => ({
        index: place + 1,
        title,
        treeVersion: '1_0',
        classId: 0,
        ascendClassId: 0,
        nodes: nodes.slice(0, 32 * (place + 1)),
        weaponSet1Nodes: [],
        weaponSet2Nodes: [],
        attributeOverrides: { str: [], dex: [], int: [] },
        sockets: {}
      })),
      activeTreeIndex: 4,
      configs: [],
      activeConfigSetId: '1'
    },
    savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
    notes: { trust: 'untrusted-third-party', text: '' }
  }
}

const EIGHT: readonly Poe2CheckUpFinding[] = [
  { basis: 'broken', kind: 'attribute', attribute: 'str', now: 61, need: 77 },
  {
    basis: 'broken',
    kind: 'spirit',
    short: 30,
    fit: { asked: 160, has: 130, off: [{ name: 'Herald of Ash', spirit: 30 }] }
  },
  { basis: 'missing', kind: 'resistance', element: 'fire', now: 48, cap: 75 },
  { basis: 'missing', kind: 'resistance', element: 'lightning', now: 61, cap: 75 },
  { basis: 'missing', kind: 'empty-slot', slot: 'Weapon 2' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Amulet' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Ring 2' },
  { basis: 'missing', kind: 'empty-slot', slot: 'Jewel 1' },
  { basis: 'missing', kind: 'empty-runes', slot: 'Body Armour', count: 2 },
  { basis: 'advice', kind: 'resistance', element: 'chaos', now: -12, cap: 75 },
  { basis: 'advice', kind: 'freeze' }
]
export const MADE_UP_FINDINGS = {
  0: [],
  2: [
    { basis: 'missing', kind: 'resistance', element: 'fire', now: 48, cap: 75 },
    { basis: 'advice', kind: 'mana', seconds: 6 }
  ],
  8: EIGHT
} as const satisfies Record<number, readonly Poe2CheckUpFinding[]>
export type FindingCount = keyof typeof MADE_UP_FINDINGS

export const madeUpCheckUp = (count: FindingCount): Poe2CheckUp =>
  ({
    facts: {
      level: 91,
      resistancePenalty: 60,
      charms: { worn: count === 8 ? 2 : 3, limit: 3 }
    },
    findings: MADE_UP_FINDINGS[count]
  }) as unknown as Poe2CheckUp

const resistance = (value: number, max: number, overCap = 0) => ({ value, max, overCap })

/** With holes the numbers are lower, and one of them is not known. */
export function madeUpStats(
  phase: Pick<Poe2CalculatedStats['phase'], 'activeSpec' | 'activeItemSet' | 'activeSkillSet'>,
  count: FindingCount
): Poe2CalculatedStats {
  const holes = count === 8
  return {
    phase,
    resources: {
      life: holes ? 1874 : 2316,
      energyShield: holes ? 2210 : 6480,
      mana: holes ? null : 1385,
      spirit: 130,
      spiritUnreserved: holes ? -30 : 12
    },
    attributes: { str: holes ? 61 : 84, dex: 58, int: 412 },
    resistances: {
      fire: resistance(count === 0 ? 75 : 48, 75, count === 0 ? 14 : 0),
      cold: resistance(count === 0 ? 77 : 75, count === 0 ? 77 : 75, 32),
      lightning: resistance(holes ? 61 : 75, 75, holes ? 0 : 3),
      chaos: resistance(holes ? -12 : 43, 75)
    },
    regeneration: { life: 42, energyShield: 0, mana: 61 },
    defences: { totalEhp: holes ? 9120 : 24870, armour: 0, evasion: 1240 },
    offence: {
      damageSource: 'player',
      fullDpsSource: 'player',
      fullDps: holes ? 31400 : 184200,
      speed: 1.87,
      critChance: holes ? null : 14.25,
      skills: [
        { name: 'Essence Drain', dps: holes ? 26100 : 152900, count: 1 },
        { name: 'Contagion', dps: holes ? 5300 : 31300, count: 1 }
      ]
    }
  } as unknown as Poe2CalculatedStats
}
