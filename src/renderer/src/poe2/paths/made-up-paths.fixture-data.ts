// Invented paths of an invented build, and a main process that remembers what is done with them.
import type { Poe2Build } from '../../../../shared/poe2/build'
import {
  ORIGINAL_PATH,
  type BuildPath,
  type OfferedPath,
  type PathNumbers,
  type Poe2PathApi
} from '../../../../shared/poe2/paths'
import type { Poe2Language } from '../preferences/preferences-store'

export const ICE = '0b9f6c1e-2d3a-4b5c-8d7e-9f0a1b2c3d4e'
/** Of another class: it goes to My builds, and is no path of this one. */
export const BOW = '3e2c9f4b-5a6d-4e8f-9a0b-2c3d4e5f6a7b'
export const SHIELD = '1c0a7d2f-3e4b-4c6d-9e8f-0a1b2c3d4e5f'

const NAMES = {
  pt: { ice: 'Raio que congela', shield: 'Só Energy Shield', bow: 'Arco de raio' },
  en: { ice: 'Freezing sparks', shield: 'Energy Shield only', bow: 'Lightning bow' }
} as const satisfies Record<Poe2Language, object>

const BEFORE: PathNumbers = {
  of: 'build',
  name: 'Lich de raio',
  draft: '',
  level: 82,
  penalty: 60,
  skill: 'Spark',
  damageFrom: 'player',
  totalFrom: 'player',
  chaosImmune: false,
  notCounted: [],
  values: {
    total_dps: 41_280,
    main_skill_dps: 38_410,
    explosion_dps: null,
    life: 1840,
    energy_shield: 1215,
    effective_life: 7930,
    mana: 1106,
    spirit_left: 8,
    max_physical_hit: 2890,
    max_fire_hit: 7420,
    max_cold_hit: 7420,
    max_lightning_hit: 6980,
    max_chaos_hit: 2510,
    fire_resistance: 75,
    cold_resistance: 75,
    lightning_resistance: 71,
    chaos_resistance: 12,
    strength: 48,
    dexterity: 77,
    intelligence: 312
  }
}
const WITH_ICE: PathNumbers = {
  ...BEFORE,
  values: {
    ...BEFORE.values,
    total_dps: 53_940,
    main_skill_dps: 51_070,
    life: 1762,
    effective_life: 7610,
    mana: 1240,
    max_physical_hit: 2770,
    max_cold_hit: 6050,
    max_chaos_hit: 2400,
    cold_resistance: 68,
    intelligence: 334
  }
}
const WITH_SHIELD: PathNumbers = {
  ...BEFORE,
  chaosImmune: true,
  values: {
    ...BEFORE.values,
    total_dps: 38_900,
    main_skill_dps: 36_120,
    life: 1,
    energy_shield: 5480,
    effective_life: 11_260,
    mana: null,
    max_physical_hit: 3950,
    max_fire_hit: 11_020,
    max_cold_hit: 11_020,
    max_lightning_hit: 10_400,
    max_chaos_hit: null,
    chaos_resistance: 0
  }
}
const NUMBERS: Readonly<Record<string, PathNumbers>> = {
  [ORIGINAL_PATH]: BEFORE,
  [ICE]: WITH_ICE,
  [SHIELD]: WITH_SHIELD
}

const original: BuildPath = {
  id: ORIGINAL_PATH,
  kind: 'original',
  name: '',
  at: null,
  since: null,
  changes: { list: [], moreStages: 0 },
  current: true
}
const madeUp = (language: Poe2Language): readonly BuildPath[] => [
  {
    id: ICE,
    kind: 'path',
    name: NAMES[language].ice,
    at: '2026-12-22T15:00:00.000Z',
    since: { key: '4', level: 65, until: 90, final: false, title: '65-90' },
    changes: {
      list: [
        {
          kind: 'item',
          slot: 'Weapon 1',
          out: { name: 'Grim Whisper', base: 'Attuned Wand', rarity: 'RARE' },
          in: { name: 'Frost Song', base: 'Attuned Wand', rarity: 'RARE' }
        },
        {
          kind: 'support',
          skill: 'Spark',
          out: ['Controlled Destruction'],
          in: ['Glaciation']
        },
        { kind: 'points', out: 6, in: 9 }
      ],
      moreStages: 1
    },
    current: false
  },
  {
    id: SHIELD,
    kind: 'path',
    name: NAMES[language].shield,
    at: '2026-12-20T15:00:00.000Z',
    since: null,
    changes: {
      list: [
        {
          kind: 'item',
          slot: 'Body Armour',
          out: { name: 'Tabula Rasa', base: 'Garment', rarity: 'UNIQUE' },
          in: { name: 'Kraken Shroud', base: 'Hexer Robe', rarity: 'RARE' }
        },
        {
          kind: 'item',
          slot: 'Jewel',
          out: null,
          in: { name: 'Blood Prism', base: 'Sapphire', rarity: 'RARE' }
        },
        { kind: 'skill', out: null, in: 'Discipline' },
        { kind: 'support', skill: 'Spark', out: ['Arcane Tempo'], in: [] },
        { kind: 'points', out: 11, in: 11 }
      ],
      moreStages: 0
    },
    current: false
  },
  {
    id: BOW,
    kind: 'path',
    name: NAMES[language].bow,
    at: '2026-12-22T16:00:00.000Z',
    since: null,
    changes: { list: [], moreStages: 0 },
    current: false
  }
]

export type PathStory = {
  readonly language: Poe2Language
  readonly build: Poe2Build
  /** The one every screen goes by as the page opens. */
  readonly inUse?: string
  /** Kept already. */
  readonly kept?: readonly string[]
  readonly isOld?: boolean
  /** The build has no room for another path. */
  readonly isFull?: boolean
}

export function pretendPaths(story: PathStory): Poe2PathApi {
  let kept = [...(story.kept ?? [])]
  let inUse = story.inUse ?? ORIGINAL_PATH
  let all = madeUp(story.language)
  const listeners = new Set<(build: string) => void>()
  const told = (): { ok: true } => {
    listeners.forEach((tell) => tell(''))
    return { ok: true }
  }
  const shown = (path: BuildPath): BuildPath => ({ ...path, current: path.id === inUse })
  const offered = (path: BuildPath): OfferedPath => ({
    path: shown(path),
    apart: path.id === BOW ? { className: 'Ranger', ascendancy: 'Deadeye', level: 30 } : null,
    kept: kept.includes(path.id),
    before: path.id === BOW ? null : BEFORE,
    after: NUMBERS[path.id] ?? null,
    isHere: true,
    isOld: story.isOld ?? false
  })
  return {
    list: async () => [original, ...all.filter(({ id }) => kept.includes(id))].map(shown),
    get: async (id) => {
      const path = all.find((one) => one.id === id)
      return path ? offered(path) : null
    },
    use: async (_build, id) => {
      if (story.isFull && id !== ORIGINAL_PATH && !kept.includes(id)) {
        return { ok: false, full: true }
      }
      kept = id === ORIGINAL_PATH ? kept : [...new Set([...kept, id])]
      inUse = id
      told()
      return { ok: true, build: story.build }
    },
    keep: async (id) => {
      kept = [...new Set([...kept, id])]
      return told()
    },
    undo: async (id) => {
      kept = kept.filter((one) => one !== id)
      return told()
    },
    code: async () => 'eNpretend',
    forgetOffers: async () => true,
    rename: async (_build, id, name) => {
      all = all.map((path) => (path.id === id ? { ...path, name } : path))
      return told()
    },
    remove: async (_build, id) => {
      all = all.filter((path) => path.id !== id)
      return told()
    },
    compare: async (_build, before, after) => ({
      before: NUMBERS[before] ?? null,
      after: NUMBERS[after] ?? null
    }),
    onChanged: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}
