import type {
  Poe2BuildAsks,
  Poe2CalculatedStats,
  Poe2CheckUpFinding,
  Poe2ItemModValues,
  Poe2PhaseReading,
  Poe2PieceWish,
  Poe2PieceWishes,
  Poe2UnreadReason
} from '../../../shared/poe2/engine'
import type { ImproveEngine, ImproveSubject } from './improve-engine'

const calculated = <T>(values: T): Poe2PhaseReading<T> => ({
  status: 'calculated',
  phaseKey: '',
  values
})

export const wish = (line: string, gain: Poe2PieceWish['gain']): Poe2PieceWish => ({
  lines: [line],
  instead: null,
  better: false,
  gain
})
export const share = (what: 'damage' | 'effectiveLife', by: number, minion = false) =>
  ({ is: 'share', what, by, minion }) as const

/** One invented character: what the engine would say of it. */
export type PretendCharacter = {
  readonly level?: number
  readonly campaign?: boolean
  readonly findings?: readonly Poe2CheckUpFinding[]
  readonly wishes?: Readonly<Record<string, readonly Poe2PieceWish[]>>
  /** Of the main skill; null when the engine cannot count it. */
  readonly damage?: number | null
  readonly unread?: Poe2UnreadReason
  readonly asks?: Partial<Poe2BuildAsks>
  readonly emptySlots?: readonly string[]
  readonly change?: Partial<ImproveSubject>
}

export const CATEGORY: Readonly<Record<string, string>> = {
  'Weapon 1': 'weapon.bow',
  Helmet: 'armour.helmet',
  'Body Armour': 'armour.chest',
  Boots: 'armour.boots',
  Amulet: 'accessory.amulet',
  'Ring 1': 'accessory.ring',
  'Ring 2': 'accessory.ring'
}

/** Every worn piece holds up ten of each resistance: a search that forgets one of them breaks it. */
const valuesOf = (slot: string, level: number): Poe2ItemModValues => ({
  slot,
  category: CATEGORY[slot]!,
  grantingBase: null,
  grantedDamage: 0,
  level,
  measured: 'main-skill',
  mainSkill: 'Contagion',
  keep: {
    resistances: { fire: 10, cold: 10, lightning: 10, chaos: 0 },
    attributes: { str: 0, dex: 0, int: 5 },
    spirit: 0
  },
  wornGain: { damage: 0, toughness: 0 },
  properties: {
    armour: null,
    evasion: null,
    energyShield: null,
    spirit: null,
    damagePerSecond: null,
    runes: 0
  },
  mods: []
})

const statsOf = (damage: number | null): Poe2CalculatedStats =>
  ({
    offence: { totalDps: damage, skills: [], ...(damage === null && { unknown: 'zero' }) },
    resources: { life: 1000, energyShield: 200 },
    resistances: Object.fromEntries(
      ['fire', 'cold', 'lightning', 'chaos'].map((name) => [name, { value: 75 }])
    ),
    phase: { mainSkill: 'Contagion' }
  }) as unknown as Poe2CalculatedStats

export function pretendImproveEngine(read: () => PretendCharacter): ImproveEngine {
  return {
    gems: async () =>
      calculated({ measured: 'main-skill', minion: false, gems: [], together: null }),
    who: async ({ build }) => {
      const {
        level = 90,
        campaign = false,
        findings = [],
        wishes = {},
        damage = 5000,
        ...more
      } = read()
      return {
        key: 'pieces',
        who: 'one',
        of: 'person',
        lent: false,
        saidLevel: level,
        level,
        piecesFrom: async () => build.character.level,
        stepsFrom: async () => build.character.level,
        build,
        point: null,
        rewardsLeft: null,
        spare: async () => 0,
        held: async () => null,
        places: Object.keys(CATEGORY),
        apart: [],
        bare: [],
        unknown: [],
        canCopy: true,
        wears: () => true,
        checkUp: async () =>
          more.unread
            ? { status: 'not-calculated', reason: more.unread }
            : calculated({
                facts: { campaign, thaws: false, emptySlots: more.emptySlots ?? [] },
                findings
              } as never),
        asks: async () => calculated(more.asks as Poe2BuildAsks),
        stats: async () => calculated(statsOf(damage)),
        otherHands: async () =>
          calculated({
            isIdle: false,
            wishes: new Map([['Weapon 1 Swap', { status: 'good' as const, wishes: [] }]]),
            values: new Map()
          }),
        wishes: async (slot, shortOf) => {
          const all = (wishes[slot] ?? []).filter(
            ({ gain }) => !shortOf || (gain.is === 'mend' && gain.what === shortOf.what)
          )
          const found: Poe2PieceWishes = { status: all.length > 0 ? 'wishes' : 'good', wishes: all }
          return calculated(found)
        },
        values: async (slot) => calculated(valuesOf(slot, level)),
        ...more.change
      }
    }
  }
}
