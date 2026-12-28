import type {
  Poe2Build,
  Poe2BuildItem,
  Poe2Gem,
  Poe2ItemRarity,
  Poe2SkillGroup
} from '../../../../shared/poe2/build'
import type {
  Poe2CalculatedStats,
  Poe2CheckUp,
  Poe2PhaseSelection,
  Poe2ResistanceStat
} from '../../../../shared/poe2/engine'

/** Everything here is invented; only the points and the names of gems and bases are the game's. */
const PATH = [
  4739, 18845, 1755, 41965, 51184, 3242, 59636, 29502, 36302, 13769, 2254, 4748, 17973, 14666, 9642,
  22691, 61027, 22314, 22821, 3823, 45522, 64046, 51968, 51335, 22290, 32404, 5501, 39037, 11672,
  48030, 62436, 3215, 58115, 52241, 94, 65393, 2732, 16790, 41372, 6715, 116, 57710, 34367, 58090,
  48774, 21540, 27658, 13542, 40783, 15358, 44255, 41905, 28573, 59541, 24035, 60741, 33922, 63009,
  37593, 46124, 63739, 14548, 3443, 55180, 34520, 23738, 45530, 17394, 49088, 47177, 40760, 21779,
  57204, 4456, 4776, 14363, 61338, 32427, 62844, 18086, 42127, 41573, 24655, 53975, 33254, 55104,
  19125, 17711, 46989, 33180, 60269, 47155, 35896, 17672, 11230, 55668, 29240, 57513, 64427, 51892,
  59387, 47754, 23455, 49740, 55847, 10881, 33112, 11838, 31977, 4828, 19044, 10159, 3567
]
const ASCENDANCY = [58751, 17788, 51142, 26085]
const STAGES = [
  { title: 'Level 12', points: 14, ascendancy: 0 },
  { title: 'Level 28', points: 32, ascendancy: 2 },
  { title: 'Level 45', points: 52, ascendancy: 2 },
  { title: 'Level 65', points: 78, ascendancy: 4 },
  { title: 'Endgame', points: 112, ascendancy: 4 }
]

const gem = (name: string, level: number, isSupport: boolean): Poe2Gem => ({
  name,
  level,
  quality: 0,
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
  supports: readonly string[]
): Poe2SkillGroup {
  const activeGems = [gem(name, level, false)]
  const supportGems = supports.map((support) => gem(support, 1, true))
  return {
    index,
    label: '',
    slot: null,
    enabled: true,
    includeInFullDps: index === 1,
    mainActiveSkill: 1,
    gems: [...activeGems, ...supportGems],
    activeGems,
    supportGems
  }
}

function item(
  id: string,
  base: string,
  rarity: Poe2ItemRarity,
  name = base,
  lines: readonly string[] = ['+38 to maximum Life']
): Poe2BuildItem {
  return {
    id,
    name,
    base,
    rarity,
    itemLevel: 34,
    levelReq: 28,
    quality: null,
    corrupted: false,
    enchantLines: [],
    runeLines: [],
    implicitLines: [],
    explicitLines: lines,
    lines
  }
}

export const PRETEND_BUILD: Poe2Build = {
  schemaVersion: 1,
  source: { kind: 'file', importedAt: '2026-01-01T00:00:00Z', fileName: 'Pretend Lich.xml' },
  character: {
    className: 'Witch',
    ascendancy: 'Lich',
    level: 30,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  sets: {
    items: [
      {
        id: '1',
        title: 'Level 28',
        weaponSet: 1,
        slots: {
          'Weapon 1': item('1', 'Attuned Wand', 'RARE', 'Dusk Branch'),
          'Weapon 2': item('2', 'Oracular Focus', 'NORMAL'),
          Helmet: item('3', 'Magus Tiara', 'RARE', 'Gloom Crown'),
          'Body Armour': item('4', 'Altar Robe', 'RARE', 'Vortex Shroud'),
          Gloves: item('5', 'Adorned Gloves', 'MAGIC', 'Hale Adorned Gloves of the Fox'),
          Boots: item('6', 'Elaborate Sandals', 'RARE', 'Doom Stride'),
          Belt: item('7', 'Fine Belt', 'RARE', 'Bramble Cord', ['Has 2 Charm Slots']),
          Amulet: item('8', 'Solar Amulet', 'RARE', 'Oath Charm'),
          'Ring 1': item('9', 'Sapphire Ring', 'RARE', 'Old Loop'),
          'Flask 1': item('10', 'Greater Life Flask', 'MAGIC'),
          'Flask 2': item('11', 'Greater Mana Flask', 'MAGIC'),
          'Charm 1': item('12', 'Thawing Charm', 'NORMAL')
        },
        jewelSockets: {},
        runes: {}
      }
    ],
    activeItemSetId: '1',
    skills: STAGES.map(({ title }, index) => ({
      id: String(index + 1),
      title,
      groups: [
        group(
          1,
          index < 1 ? 'Contagion' : 'Essence Drain',
          4 + index * 4,
          [
            ['Magnified Area I'],
            ['Controlled Destruction', 'Chaos Attunement'],
            ['Controlled Destruction', 'Prolonged Duration II', 'Unleash'],
            ['Controlled Destruction', 'Prolonged Duration II', 'Unleash', 'Swift Affliction II'],
            ['Controlled Destruction', 'Prolonged Duration II', 'Unleash', 'Swift Affliction II']
          ][index] ?? []
        ),
        group(2, 'Despair', 3 + index * 3, ['Heightened Curse'])
      ]
    })),
    activeSkillSetId: '2',
    trees: STAGES.map(({ title, points, ascendancy }, index) => ({
      index: index + 1,
      title,
      treeVersion: '0_4' as const,
      classId: 1,
      ascendClassId: 2,
      nodes: [54447, ...PATH.slice(0, points), ...ASCENDANCY.slice(0, ascendancy)],
      weaponSet1Nodes: [],
      weaponSet2Nodes: [],
      attributeOverrides: { str: [], dex: [], int: [39037, 11672] },
      sockets: {}
    })),
    activeTreeIndex: 2,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
}

const [worn] = PRETEND_BUILD.sets.items
export const PRETEND_BUILD_WITH_UNIQUE: Poe2Build = {
  ...PRETEND_BUILD,
  sets: {
    ...PRETEND_BUILD.sets,
    items: worn
      ? [
          {
            ...worn,
            slots: {
              ...worn.slots,
              'Body Armour': item('4', 'Altar Robe', 'UNIQUE', 'Pretend Ember Robe')
            }
          }
        ]
      : []
  }
}

const resistance = (value: number): Poe2ResistanceStat => ({
  value: Math.min(75, value),
  overCap: Math.max(0, value - 75),
  max: 75
})
const nothing = <K extends string>(keys: readonly K[]): Record<K, null> =>
  Object.fromEntries(keys.map((key) => [key, null])) as Record<K, null>

export const pretendStats = (asked: Poe2PhaseSelection): Poe2CalculatedStats => ({
  kind: 'calculated-now',
  calculatedNow: true,
  pobVersion: 'pretend',
  phase: {
    level: 30,
    className: 'Witch',
    ascendancy: 'Lich',
    activeSpec: asked.spec ?? 0,
    activeItemSet: asked.itemSet ?? 0,
    activeSkillSet: asked.skillSet ?? 0,
    activeConfigSet: 1,
    mainSocketGroup: 1,
    mainSkill: 'Essence Drain',
    activeWeaponSet: asked.weaponSet ?? 1,
    allocatedNodeCount: 32
  },
  resources: {
    life: 612,
    energyShield: 487,
    mana: 344,
    spirit: 60,
    spiritReserved: 30,
    spiritUnreserved: 30
  },
  attributes: { str: 24, dex: 31, int: 148, reqStr: 0, reqDex: 0, reqInt: 96 },
  resistances: {
    fire: resistance(22),
    cold: resistance(81),
    lightning: resistance(48),
    chaos: resistance(-12)
  },
  defences: nothing([
    'totalEhp',
    'armour',
    'physicalDamageReduction',
    'evasion',
    'evadeChance',
    'physMaxHit',
    'fireMaxHit',
    'coldMaxHit',
    'lightningMaxHit',
    'chaosMaxHit'
  ]),
  regeneration: nothing(['life', 'energyShield', 'mana']),
  offence: {
    ...nothing([
      'totalDotDps',
      'fullDotDps',
      'averageHit',
      'speed',
      'critChance',
      'critMultiplier',
      'hitChance'
    ]),
    fullDps: 1830,
    combinedDps: 1830,
    totalDps: 1830,
    skills: []
  }
})

export const PRETEND_CHECK_UP: Poe2CheckUp = {
  facts: {
    level: 30,
    resistances: {
      fire: { now: 22, cap: 75 },
      cold: { now: 75, cap: 75 },
      lightning: { now: 48, cap: 75 },
      chaos: { now: -12, cap: 75 }
    },
    resistancePenalty: 0,
    campaign: true,
    rewards: { fire: 0, cold: 0, lightning: 0, spirit: 0, anyTaken: true },
    chaosImmune: false,
    attributes: {
      str: { now: 24, need: 0 },
      dex: { now: 31, need: 0 },
      int: { now: 148, need: 96 }
    },
    spiritLeft: 30,
    emptySlots: ['Ring 2'],
    emptyRunes: [{ slot: 'Body Armour', count: 1 }],
    boots: { name: 'Doom Stride', unique: false, now: 0, best: 25, common: 20 },
    charms: { worn: 1, limit: 2 },
    thaws: true,
    mana: { pool: 344, spent: 30, back: 14 }
  },
  findings: [
    { kind: 'empty-slot', basis: 'missing', slot: 'Ring 2' },
    { kind: 'resistance', basis: 'missing', element: 'fire', now: 22, cap: 75 },
    { kind: 'resistance', basis: 'missing', element: 'lightning', now: 48, cap: 75 },
    { kind: 'resistance', basis: 'missing', element: 'chaos', now: -12, cap: 75 },
    {
      kind: 'slow-boots',
      basis: 'advice',
      name: 'Doom Stride',
      unique: false,
      now: 0,
      common: 20,
      best: 25
    },
    { kind: 'empty-runes', basis: 'advice', slot: 'Body Armour', count: 1 }
  ]
}
