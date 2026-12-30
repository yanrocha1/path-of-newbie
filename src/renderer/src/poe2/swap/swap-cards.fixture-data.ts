import type { Poe2Build, Poe2BuildItem } from '../../../../shared/poe2/build'
import type { SwapCard } from '../../../../shared/poe2/swap'

/** Everything here is invented. */
const numbers = { life: 1240, shield: 310, damage: 1830, fire: 62, cold: 41, lightning: 38 }

export const SUPPORT: SwapCard = {
  kind: 'support',
  slot: null,
  skill: { name: 'Contagion', gem: 'contagion' },
  out: [{ name: 'Swift Affliction I' }],
  in: [{ name: 'Magnified Area II' }],
  before: { ...numbers, chaos: 0 },
  after: { ...numbers, chaos: 0, damage: 2105 },
  damage: { of: 'main-skill', skill: 'Contagion', from: 'player', countsSwap: true },
  manaCost: 0.29,
  unread: [],
  lacks: {},
  points: null
}

export const ITEM: SwapCard = {
  ...SUPPORT,
  kind: 'item',
  slot: 'weapon',
  skill: null,
  out: [
    { name: 'Dusk Branch', base: 'Withered Wand', rarity: 'RARE' },
    { name: 'Twig Focus', base: 'Twig Focus', rarity: 'MAGIC' }
  ],
  in: [
    {
      name: 'Horror Spire',
      base: 'Ashen Staff',
      rarity: 'RARE',
      lines: ['+35 to maximum Life', '+15% to Lightning Resistance', '62% increased Spell Damage']
    }
  ],
  after: { life: 1275, shield: 180, damage: 2440, fire: 50, cold: 41, lightning: 53, chaos: 0 },
  damage: { of: 'total', skill: 'Contagion', from: 'player', countsSwap: true },
  manaCost: null,
  lacks: { int: 14 },
  level: { asks: 65, has: 42 }
}

/** A staff that raises the explosion of a Herald and takes from the attack that feeds it. */
export const HERALD_STAFF: SwapCard = {
  ...ITEM,
  out: [{ name: 'Oak Song', base: 'Gothic Quarterstaff', rarity: 'RARE' }],
  in: [{ name: 'Dread Pole', base: 'Gothic Quarterstaff', rarity: 'RARE' }],
  before: { ...numbers, chaos: 0, damage: 180 },
  after: { ...numbers, chaos: 0, damage: 129 },
  explosion: { before: 179, after: 190 },
  damage: { of: 'main-skill', skill: 'Whirling Assault', from: 'player', countsSwap: true },
  worse: [],
  lacks: {},
  level: null
}

export const POINT: SwapCard = {
  ...SUPPORT,
  kind: 'point',
  skill: null,
  out: [],
  in: [
    ...Array.from({ length: 5 }, () => ({ name: 'Attribute' })),
    { name: 'Energy Shield Recharge' },
    { name: 'Mana Blessing' }
  ],
  after: { ...numbers, chaos: 0, life: 1290 },
  damage: { of: 'main-skill', skill: 'Contagion', from: 'player', countsSwap: true },
  manaCost: null,
  points: { spent: 7, back: 0, attributes: 5, attribute: null, node: 61027 }
}

const ASCENDANCY_POINTS = { back: 0, total: 6, most: 8, choose: [] }
/** Two points of the Abyssal Lich, with the names and the effect the game shows in it, which the build does not have to spare in its file. */
export const ASCENDANCY: SwapCard = {
  ...POINT,
  in: [
    { name: 'Minion Reservation Efficiency' },
    {
      name: 'Umbral Well',
      lines: [
        'Skeletal Minions you would create instead grant you Umbral Souls for each Minion you would have created'
      ]
    }
  ],
  points: {
    spent: 0,
    back: 0,
    attributes: 0,
    attribute: null,
    node: 26085,
    ascendancy: { ...ASCENDANCY_POINTS, spent: 2 }
  }
}
export const ASCENDANCY_SWAP: SwapCard = {
  ...ASCENDANCY,
  out: [{ name: 'Eldritch Empowerment' }, { name: 'Energy Shield' }],
  in: [
    { name: 'Energy Shield' },
    {
      name: 'Crystalline Phylactery',
      lines: [
        'Can Socket a non-Unique Basic Jewel into the Phylactery',
        '100% increased Effect of the Socketed Jewel',
        '50% more Mana Cost of Skills if you have no Energy Shield'
      ]
    }
  ],
  after: { ...numbers, chaos: 0, shield: 402 },
  points: {
    ...ASCENDANCY.points!,
    node: 17788,
    ascendancy: { ...ASCENDANCY_POINTS, spent: 2, back: 2, total: 8 }
  }
}

/** What the engine does not give: said, never a zero. */
export const UNKNOWN: SwapCard = {
  ...SUPPORT,
  before: { ...SUPPORT.before, damage: null, shield: null },
  after: { ...SUPPORT.after, damage: null, shield: null },
  damage: { ...SUPPORT.damage, countsSwap: false, skill: 'Essence Drain' },
  manaCost: null,
  unread: ['Swift Affliction I'],
  out: [],
  lacks: { int: null }
}

function item(id: string, piece: SwapCard['in'][number]): Poe2BuildItem {
  return {
    id,
    name: piece.name,
    base: piece.base ?? piece.name,
    rarity: piece.rarity ?? 'NORMAL',
    itemLevel: null,
    levelReq: null,
    quality: null,
    corrupted: false,
    enchantLines: [],
    runeLines: [],
    implicitLines: [],
    explicitLines: ['+35 to maximum Life'],
    lines: ['+35 to maximum Life']
  }
}

export const BUILD: Poe2Build = {
  schemaVersion: 1,
  source: { kind: 'file', importedAt: '2026-01-01T00:00:00Z', fileName: 'Pretend.xml' },
  character: {
    className: 'Witch',
    ascendancy: 'Abyssal Lich',
    level: 42,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  sets: {
    items: [
      {
        id: '1',
        title: '',
        weaponSet: 1,
        slots: {
          'Weapon 1': item('1', ITEM.in[0]!),
          'Ring 1': item('2', { name: 'Old Loop', base: 'Sapphire Ring', rarity: 'RARE' })
        },
        jewelSockets: {},
        runes: {}
      }
    ],
    activeItemSetId: '1',
    skills: [{ id: '1', title: '', groups: [] }],
    activeSkillSetId: '1',
    trees: [
      {
        index: 1,
        title: '',
        treeVersion: '0_4',
        classId: 1,
        ascendClassId: 0,
        nodes: [54447, 44871, 56216, 9485, 60685, 1826, 39037, 517, 61027],
        weaponSet1Nodes: [],
        weaponSet2Nodes: [],
        attributeOverrides: { str: [], dex: [], int: [] },
        sockets: {}
      }
    ],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: { Life: 1275 } },
  notes: { trust: 'untrusted-third-party', text: '' }
}
