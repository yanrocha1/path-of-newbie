// An invented monk late in the game: a dagger and a staff, six pieces copied and the others not.
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { LIVE_OFF, NO_PIECES, type OwnNumbers, type OwnPieces } from '../../../../shared/poe2/live'
import type { Poe2PhaseSelection } from '../../../../shared/poe2/engine'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { useBuild } from '../build/current-build'
import { PRETEND_CHECK_UP, pretendStats } from '../playing/pretend-build.fixture-data'
import { prepare, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { GOAL, MONK } from './own-and-goal-builds.fixture-data'
import { useOwnPieces } from './own-pieces-store'
import { useLive } from './live-store'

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
/** Both hands go to the second set, which asks for what they hold. */
const MACE: OwnPieces['worn'][number] = {
  slot: 'Weapon 1',
  name: 'Doom Crack',
  base: 'Bandit Mace',
  kind: 'mace',
  rarity: 'rare',
  text: copied('One Hand Maces', 'Rare', ['Doom Crack', 'Bandit Mace'], '+21 to Strength')
}
const SHIELD: OwnPieces['worn'][number] = {
  slot: 'Weapon 2',
  name: 'Grim Ward',
  base: 'Aged Tower Shield',
  kind: 'shield',
  rarity: 'rare',
  text: copied('Shields', 'Rare', ['Grim Ward', 'Aged Tower Shield'], '+64 to maximum Life')
}
export const MACE_AND_SHIELD: OwnPieces = { ...SIX_PIECES, worn: [MACE, SHIELD, ...OTHERS] }
export const MACE_AND_SHIELD_MOVED: OwnPieces = {
  ...SIX_PIECES,
  worn: [{ ...MACE, slot: 'Weapon 1 Swap' }, { ...SHIELD, slot: 'Weapon 2 Swap' }, ...OTHERS]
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
  all: readonly [number, number, number, number],
  // The build hits with one skill, and the person, for now, with another.
  [mainSkill, damage]: readonly [string, number] = ['Tempest Flurry', 61240]
) => {
  const stats = pretendStats(stage)
  const [fire, cold, lightning, chaos] = all.map(resistance)
  return {
    ...stats,
    phase: { ...stats.phase, level: 92, className: 'Monk', ascendancy: 'Invoker', mainSkill },
    offence: { ...stats.offence, fullDps: 0, combinedDps: damage, totalDps: damage },
    resources: { ...stats.resources, life, energyShield: shield },
    resistances: { fire: fire!, cold: cold!, lightning: lightning!, chaos: chaos! }
  }
}
const ON_THEM = ['Whirling Assault', 9310] as const
export const OWN_NUMBERS = {
  status: 'calculated',
  stats: statsOf({ spec: 5, itemSet: 1, skillSet: 5 }, 1384, 962, [41, 75, 58, -9], ON_THEM),
  ownPieces: WORN.length,
  unread: [],
  withoutAscendancy: false,
  attributes: { free: 9, fixed: { str: 24, dex: 31, int: 103 }, said: false },
  progress: 'end'
} as const satisfies OwnNumbers

const SECOND_NUMBERS: OwnNumbers = {
  ...OWN_NUMBERS,
  stats: statsOf(
    { spec: 5, itemSet: 1, skillSet: 5, weaponSet: 2 },
    1384,
    902,
    [41, 63, 58, -9],
    ON_THEM
  )
}

export function showMonk(
  story: Story,
  pieces: OwnPieces = SIX_PIECES,
  shown: Poe2Build = MONK,
  /** No skill works with the weapons of the second set. */
  onlyFirst = false
): void {
  prepare({ card: null, canFollow: true, ...story })
  const state = {
    ...LIVE_OFF,
    on: true,
    className: 'invoker' as const,
    character: { level: 92, taken: TAKEN, source: 'game-log' as const, at: '2026-01-01T00:00:00Z' }
  }
  pretendAlso({
    poe2Build: { getCurrent: async () => shown },
    poe2Live: {
      get: async () => state,
      getPieces: async () => pieces,
      passWeapons: async (passes) => {
        const worn = pieces.worn.map((one) => {
          const pass = passes.find(({ slot, text }) => one.slot === slot && one.text === text)
          return pass ? { ...one, slot: pass.to } : one
        })
        const now = { ...pieces, worn }
        useOwnPieces.setState({ pieces: now })
        return now
      },
      numbers: async (weaponSet) =>
        pieces.worn.length === 0
          ? { status: 'not-calculated', reason: 'no-pieces' }
          : weaponSet === 2 && !onlyFirst
            ? SECOND_NUMBERS
            : OWN_NUMBERS
    },
    poe2Engine: {
      selectPhase: async (stage) => ({
        status: 'calculated',
        phaseKey: 'pretend',
        fromCache: false,
        stats: statsOf(stage, 2210, 1745, [78, 82, 75, 34])
      }),
      numbersAt: async (stage) => ({
        status: 'calculated',
        phaseKey: 'pretend',
        values: onlyFirst
          ? statsOf({ ...stage, weaponSet: 1 }, 2210, 1745, [78, 82, 75, 34])
          : statsOf(stage, 2210, 1888, [78, 82, 75, 34])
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
  const told = summariseBuild(shown)
  usePoe2Preferences.setState({ build: told.key })
  useBuild.setState({ build: shown, told, selection: savedSelection(shown), loaded: true })
}
