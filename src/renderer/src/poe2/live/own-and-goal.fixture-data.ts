// An invented monk late in the game: a dagger and a staff, six pieces copied and the others not.
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2Build, Poe2BuildItem, Poe2ItemRarity } from '../../../../shared/poe2/build'
import {
  LIVE_OFF,
  NO_PIECES,
  type OwnNumbers,
  type OwnPieces,
  type OwnSlot
} from '../../../../shared/poe2/live'
import type { Poe2PhaseSelection } from '../../../../shared/poe2/engine'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import {
  PRETEND_BUILD,
  PRETEND_CHECK_UP,
  pretendStats
} from '../playing/pretend-build.fixture-data'
import { prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useOwnPieces } from './own-pieces-store'
import { useLive } from './live-store'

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

const GOAL: Record<string, Poe2BuildItem> = {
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

const copied = (kind: string, rarity: string, names: readonly string[], lines: string): string =>
  `Item Class: ${kind}\nRarity: ${rarity}\n${names.join('\n')}\n--------\nItem Level: 78\n--------\n${lines}`

const WORN: OwnPieces['worn'] = [
  {
    slot: 'Weapon 1',
    name: 'Gloom Fang',
    base: 'Cinquedea',
    kind: 'dagger',
    rarity: 'rare',
    text: copied(
      'Daggers',
      'Rare',
      ['Gloom Fang', 'Cinquedea'],
      'Adds 18 to 33 Physical Damage\n9% increased Attack Speed\n+21 to Dexterity'
    )
  },
  {
    slot: 'Weapon 1 Swap',
    name: 'Storm Branch',
    base: 'Sinister Quarterstaff',
    kind: 'quarterstaff',
    rarity: 'rare',
    text: copied(
      'Quarterstaves',
      'Rare',
      ['Storm Branch', 'Sinister Quarterstaff'],
      GOAL['Weapon 1 Swap']!.lines.join('\n')
    )
  },
  {
    slot: 'Helmet',
    name: 'Grim Veil',
    base: 'Hooded Mask',
    kind: 'helmet',
    rarity: 'rare',
    text: copied(
      'Helmets',
      'Rare',
      ['Grim Veil', 'Hooded Mask'],
      '+54 to maximum Life\n+22% to Fire Resistance'
    )
  },
  {
    slot: 'Body Armour',
    name: 'Ash Shroud',
    base: "Pilgrim's Vestments",
    kind: 'body',
    rarity: 'rare',
    text: copied(
      'Body Armours',
      'Rare',
      ['Ash Shroud', "Pilgrim's Vestments"],
      '+76 to maximum Life\n+31% to Lightning Resistance\n48% increased Evasion and Energy Shield'
    )
  },
  {
    slot: 'Ring 1',
    name: 'Pale Loop',
    base: 'Sapphire Ring',
    kind: 'ring',
    rarity: 'rare',
    text: copied('Rings', 'Rare', ['Pale Loop', 'Sapphire Ring'], '+45% to Cold Resistance')
  },
  {
    slot: 'Boots',
    name: 'Dusk Trail',
    base: 'Elaborate Sandals',
    kind: 'boots',
    rarity: 'rare',
    text: copied(
      'Boots',
      'Rare',
      ['Dusk Trail', 'Elaborate Sandals'],
      '20% increased Movement Speed\n+33 to maximum Life'
    )
  }
]
const TAKEN = MONK.sets.trees[4]!.nodes.slice(0, -7)

export const SIX_PIECES: OwnPieces = {
  ...NO_PIECES,
  worn: WORN,
  canUndo: true,
  everyone: WORN.length
}

const STAFF = WORN.find(({ slot }) => slot === 'Weapon 1 Swap')!
const OTHERS = WORN.filter(({ slot }) => !slot.startsWith('Weapon'))
/** The staff alone, kept in the first set. */
export const STAFF_IN_FIRST: OwnPieces = {
  ...SIX_PIECES,
  worn: [{ ...STAFF, slot: 'Weapon 1' }, ...OTHERS]
}
export const STAFF_IN_SECOND: OwnPieces = { ...SIX_PIECES, worn: [STAFF, ...OTHERS] }
/** The dagger took the place of the staff. */
export const STAFF_DISPLACED: OwnPieces = {
  ...SIX_PIECES,
  worn: WORN.filter((one) => one !== STAFF),
  displaced: [{ ...STAFF, slot: 'Weapon 1' }]
}

const resistance = (value: number) => ({
  value: Math.min(75, value),
  overCap: Math.max(0, value - 75),
  max: 75
})
const statsOf = (
  stage: Poe2PhaseSelection,
  life: number,
  shield: number,
  all: readonly [number, number, number, number]
) => {
  const stats = pretendStats(stage)
  const [fire, cold, lightning, chaos] = all.map(resistance)
  return {
    ...stats,
    phase: { ...stats.phase, level: 92, className: 'Monk', ascendancy: 'Invoker' },
    resources: { ...stats.resources, life, energyShield: shield },
    resistances: { fire: fire!, cold: cold!, lightning: lightning!, chaos: chaos! }
  }
}
const OWN_NUMBERS: OwnNumbers = {
  status: 'calculated',
  stats: statsOf({ spec: 5, itemSet: 1, skillSet: 5 }, 1384, 962, [41, 75, 58, -9]),
  ownPieces: WORN.length,
  unread: [],
  withoutAscendancy: false,
  progress: 'end'
}

export function showMonk(story: Story, pieces: OwnPieces = SIX_PIECES): void {
  prepare({ card: null, canFollow: true, ...story })
  const state = {
    ...LIVE_OFF,
    on: true,
    className: 'invoker' as const,
    character: { level: 92, taken: TAKEN, source: 'game-log' as const, at: '2026-01-01T00:00:00Z' }
  }
  pretendAlso({
    poe2Build: { getCurrent: async () => MONK },
    poe2Live: {
      get: async () => state,
      getPieces: async () => pieces,
      rightPlace: async ({ slot, text }, to) => ({
        ...pieces,
        worn: pieces.worn.map((one) =>
          one.slot === slot && one.text === text ? { ...one, slot: to as OwnSlot } : one
        )
      }),
      numbers: async () =>
        pieces.worn.length > 0 ? OWN_NUMBERS : { status: 'not-calculated', reason: 'no-pieces' }
    },
    poe2Engine: {
      selectPhase: async (stage) => ({
        status: 'calculated',
        phaseKey: 'pretend',
        fromCache: false,
        stats: statsOf(stage, 2210, 1745, [78, 82, 75, 34])
      }),
      checkUp: async () => ({
        status: 'calculated',
        phaseKey: 'pretend',
        values: { ...PRETEND_CHECK_UP, findings: [] }
      }),
      getTreeData: async () =>
        (await import('../../../../../resources/poe2-trees/0_4.json'))
          .default as unknown as Poe2CompactTree
    }
  })
  useLive.setState({ state, seenTrouble: null })
  useOwnPieces.setState({ pieces, later: null, seenChange: null })
  const told = summariseBuild(MONK)
  usePoe2Preferences.setState({ build: told.key })
  useBuild.setState({ build: MONK, told, selection: savedSelection(MONK), loaded: true })
}
