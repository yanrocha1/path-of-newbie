// The invented person of the approved pictures (docs/path-of-newbie/visual/novo): the same tree, the
// same pieces and the same numbers, so that a picture of the app can be put beside each of them.
import savedTree from '../../../../../resources/poe2-trees/1_0.json'
import type { Poe2Build, Poe2BuildItem } from '../../../../shared/poe2/build'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import type { Poe2CalculatedStats, Poe2WishesOfPiece } from '../../../../shared/poe2/engine'
import { LIVE_OFF, NO_PIECES, type OwnNumbers, type OwnPieces } from '../../../../shared/poe2/live'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useLive } from '../live/live-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { prepare, type Story } from '../playing/pretend-app.fixture-data'
import {
  PRETEND_BUILD,
  PRETEND_CHECK_UP,
  pretendStats
} from '../playing/pretend-build.fixture-data'
import { pretendAlso, type MainAnswers } from '../playing/pretend-main.fixture-data'
import { useLeveling } from '../leveling/leveling-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { approvedSkill as skill } from './approved-skill.fixture-data'
import { APPROVED_WISHES } from './approved-wishes.fixture-data'
import { APPROVED_ROAD, APPROVED_ROAD_LEVEL } from './approved-leveling.fixture-data'

const TREE = savedTree as unknown as Poe2CompactTree
const START = 54447
/** Breath of Fire, and the two points before it, which the person has. */
const NEXT = 24655
export const LEVEL = 42

type Way = readonly number[]
/** Named points of the game, each joined to what is already there by the shortest way. */
const COMMON: Way = [
  3823, 5501, 61027, 57710, 41573, 40783, 48774, 13542, 33922, 46124, 64046, 51335, 2254, 64037
]
const FIRST: Way = [8397, 34553, 44293, 15969, 46358]
const SECOND: Way = [41905, 59541, 55180, 23738, 28573, 45530, 44255]
const LATER: Way = [63739, 16790, 18086, 61338, 60878, 24087]

function joined(tree: Poe2CompactTree, held: Way, to: Way, not: ReadonlySet<number>): number[] {
  const all: number[] = []
  for (const goal of to) {
    const from = new Map<number, number | null>([...held, ...all].map((id) => [id, null]))
    const line = [...from.keys()]
    for (const id of line) {
      for (const next of tree.nodes[String(id)]?.edges ?? []) {
        const node = tree.nodes[String(next)]
        if (node && !node.ascendancy && !from.has(next) && !not.has(next)) {
          from.set(next, id)
          line.push(next)
        }
      }
    }
    const way: number[] = []
    for (let at: number | null = goal; at !== null && from.get(at) !== null;) {
      way.unshift(at)
      at = from.get(at) ?? null
    }
    all.push(...way)
  }
  return all
}

const piece = (
  name: string,
  base: string,
  lines: readonly string[] = ['+38 to maximum Life']
): Poe2BuildItem => ({
  id: name,
  name,
  base,
  rarity: 'RARE',
  itemLevel: 40,
  levelReq: 36,
  quality: null,
  corrupted: false,
  enchantLines: [],
  runeLines: [],
  implicitLines: [],
  explicitLines: lines,
  lines
})

const ASKED: Readonly<Record<string, Poe2BuildItem>> = {
  'Weapon 1': piece('Hollow Song', 'Attuned Wand', [
    '74% increased Chaos Damage',
    '+4 to Level of all Chaos Spell Skills'
  ]),
  'Weapon 2': piece('Vortex Song', 'Oracular Focus'),
  Helmet: piece('Rune Crown', 'Magus Tiara', ['+31% to Fire Resistance']),
  Amulet: piece('Oath Charm', 'Solar Amulet'),
  'Body Armour': piece('Vortex Shroud', 'Vile Robe', ['+92 to maximum Life']),
  'Ring 1': piece('Old Loop', 'Sapphire Ring'),
  Gloves: piece('Pale Grip', 'Adorned Gloves'),
  Belt: piece('Bramble Cord', 'Fine Belt'),
  'Ring 2': piece('Doom Loop', 'Amethyst Ring', ['+38% to Lightning Resistance']),
  Boots: piece('Doom Stride', 'Elaborate Sandals', ['30% increased Movement Speed'])
}
const SECOND_SET = { 'Weapon 1 Swap': piece('Grave Song', 'Bone Wand') }
/** What the person wears where the build asks for another. */
const OTHERS: Readonly<Record<string, Poe2BuildItem>> = {
  'Weapon 1': piece('Dusk Branch', 'Attuned Wand', [
    '41% increased Chaos Damage',
    '12% increased Cast Speed'
  ]),
  Helmet: piece('Gloom Crown', 'Magus Tiara', ['+12% to Fire Resistance']),
  'Body Armour': piece('Ash Shroud', 'Altar Robe', ['+41 to maximum Life']),
  'Ring 2': piece('Grim Loop', 'Sapphire Ring', ['+9% to Lightning Resistance']),
  Boots: piece('Dusk Trail', 'Elaborate Sandals', ['10% increased Movement Speed'])
}
const KIND: Readonly<Record<string, readonly [string, string]>> = {
  'Weapon 1': ['wand', 'Wands'],
  'Weapon 2': ['focus', 'Foci'],
  Helmet: ['helmet', 'Helmets'],
  Amulet: ['amulet', 'Amulets'],
  'Body Armour': ['body', 'Body Armours'],
  'Ring 1': ['ring', 'Rings'],
  'Ring 2': ['ring', 'Rings'],
  Gloves: ['gloves', 'Gloves'],
  Belt: ['belt', 'Belts'],
  Boots: ['boots', 'Boots']
}
const WORN: OwnPieces['worn'] = Object.entries({ ...ASKED, ...OTHERS }).map(
  ([slot, { name, base, lines }]) => {
    const [kind, plural] = KIND[slot]!
    return {
      slot,
      name,
      base,
      kind,
      rarity: 'rare',
      text: `Item Class: ${plural}\nRarity: Rare\n${name}\n${base}\n--------\nItem Level: 40\n--------\n${lines.join('\n')}`
    } as OwnPieces['worn'][number]
  }
)

function buildOf(tree: Poe2CompactTree): { build: Poe2Build; taken: readonly number[] } {
  const none = new Set<number>([NEXT])
  const common = joined(tree, [START], COMMON, none)
  const held = [START, ...common]
  const one = joined(tree, held, FIRST, none).slice(0, 12)
  const two = joined(tree, held, SECOND, new Set([...none, ...one])).slice(0, 12)
  const later = joined(tree, held, LATER, new Set([...none, ...one, ...two])).slice(0, 11)
  const spec = PRETEND_BUILD.sets.trees[0]!
  const build: Poe2Build = {
    ...PRETEND_BUILD,
    source: { kind: 'file', importedAt: 'invented-approved', fileName: 'Voidbound Lich.xml' },
    character: { ...PRETEND_BUILD.character, level: LEVEL },
    sets: {
      ...PRETEND_BUILD.sets,
      items: [
        {
          ...PRETEND_BUILD.sets.items[0]!,
          title: 'Voidbound Lich',
          slots: { ...ASKED, ...SECOND_SET }
        }
      ],
      skills: [
        {
          id: '1',
          title: 'Voidbound Lich',
          groups: [
            skill(1, 'Essence Drain', [
              'Controlled Destruction',
              'Rapid Casting II',
              'Chaos Attunement'
            ]),
            skill(2, 'Contagion', ['Magnified Area II', 'Prolonged Duration II']),
            skill(3, 'Withering Presence', ['Heightened Curse'])
          ]
        }
      ],
      activeSkillSetId: '1',
      trees: [
        {
          ...spec,
          index: 1,
          title: 'Voidbound Lich',
          treeVersion: '1_0' as const,
          nodes: [START, ...common, NEXT, ...one, ...two, ...later],
          weaponSet1Nodes: one,
          weaponSet2Nodes: two,
          attributeOverrides: { str: [], dex: [], int: [] }
        }
      ],
      activeTreeIndex: 1
    }
  }
  return { build, taken: [...common, ...one.slice(0, 11), ...two.slice(0, 11)] }
}

const resistance = (value: number) => ({ value, overCap: 0, max: 75 })
function statsOf(
  [damage, life, energyShield, mana, spiritReserved]: readonly [
    number,
    number,
    number,
    number,
    number
  ],
  [fire, cold, lightning, chaos]: readonly [number, number, number, number]
): Poe2CalculatedStats {
  const stats = pretendStats({ spec: 1, itemSet: 1, skillSet: 1 })
  return {
    ...stats,
    phase: { ...stats.phase, level: LEVEL },
    offence: { ...stats.offence, fullDps: damage, combinedDps: damage, totalDps: damage },
    resources: {
      life,
      energyShield,
      mana,
      spirit: 100,
      spiritReserved,
      spiritUnreserved: 100 - spiritReserved
    },
    resistances: {
      fire: resistance(fire),
      cold: resistance(cold),
      lightning: resistance(lightning),
      chaos: resistance(chaos)
    }
  }
}
const OWN: OwnNumbers = {
  status: 'calculated',
  stats: statsOf([4180, 1284, 647, 806, 60], [58, 75, 66, 19]),
  ownPieces: WORN.length,
  unread: [],
  withoutAscendancy: false,
  progress: 'end'
}
const WITH_WAND: OwnNumbers = {
  ...OWN,
  stats: statsOf([5560, 1284, 647, 806, 60], [58, 75, 66, 19])
}
const GOAL = statsOf([9870, 1640, 905, 870, 100], [75, 75, 75, 41])

const { build: APPROVED, taken: TAKEN } = buildOf(TREE)
export { APPROVED }

export const PIECES: OwnPieces = { ...NO_PIECES, worn: WORN, everyone: WORN.length }
export const followedAt = (level: number) => ({
  ...LIVE_OFF,
  on: true,
  ai: 'on' as const,
  className: 'lich' as const,
  characters: [{ id: 'one', name: '', className: 'lich' as const, level, points: TAKEN.length }],
  character: {
    level,
    taken: TAKEN,
    source: 'game-log' as const,
    at: '2026-01-01T00:00:00Z'
  }
})
const FOLLOWED = followedAt(LEVEL)
const calculated = { status: 'calculated' as const, phaseKey: 'pretend' }

/** The engine measures the piece the person wears, and says which it is. */
export function ownHead(slot: string): Poe2WishesOfPiece['own'] {
  const text = PIECES.worn.find((one) => one.slot === slot)?.text
  return text ? { head: headOfItem(text) } : null
}

/** What the main process would answer about this person. */
export const APPROVED_MAIN: MainAnswers = {
  poe2Build: { getCurrent: async () => APPROVED },
  poe2Live: {
    get: async () => FOLLOWED,
    getPieces: async () => PIECES,
    numbers: async () => OWN,
    numbersWith: async ({ slot }) => (slot === 'weapon' ? WITH_WAND : OWN)
  },
  poe2Engine: {
    getTreeData: async () => TREE,
    selectPhase: async () => ({ ...calculated, fromCache: false, stats: GOAL }),
    pieceWishes: async ({ slot }) => ({
      ...calculated,
      values: { status: 'wishes', wishes: APPROVED_WISHES[slot] ?? [], own: ownHead(slot) }
    }),
    numbersAt: async () => ({ ...calculated, values: GOAL }),
    checkUp: async () => ({ ...calculated, values: { ...PRETEND_CHECK_UP, findings: [] } })
  }
}
export const APPROVED_BOT = { agentName: 'Farofa', agentFace: 'ember' } as const

/** The same answers where the app keeps them. */
export function tellApproved(): void {
  useLive.setState({ state: FOLLOWED, seenTrouble: null })
  useOwnPieces.setState({ pieces: PIECES, later: null, seenChange: null })
  const told = summariseBuild(APPROVED)
  usePoe2Preferences.setState({ build: told.key, ...APPROVED_BOT })
  useCopiedItem.setState({ state: { on: true, broken: false, card: null } })
  useBuild.setState({ build: APPROVED, told, selection: savedSelection(APPROVED), loaded: true })
}

export function showApproved(story: Story = {}): void {
  prepare({ card: null, ...story })
  usePoe2Preferences.setState({ chatOpen: false })
  pretendAlso(APPROVED_MAIN)
  tellApproved()
}

/** The same person some levels before, on the road. */
export function showApprovedRoad(story: Story = {}): void {
  showApproved({ tab: 'leveling', ...story })
  const followed = followedAt(APPROVED_ROAD_LEVEL)
  pretendAlso({
    poe2Live: { ...APPROVED_MAIN.poe2Live, get: async () => followed },
    poe2Leveling: { get: async () => APPROVED_ROAD }
  })
  useLive.setState({ state: followed })
  useLeveling.setState({ plan: APPROVED_ROAD, isRead: true, failed: false })
  usePoe2Preferences.setState({ levelingView: 'road', spoilers: false })
}
