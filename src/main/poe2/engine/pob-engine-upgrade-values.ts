import type {
  Poe2MeasuredChange,
  Poe2MeasuredNodeSwap,
  Poe2NodeSwap,
  Poe2NodeToAdd,
  Poe2NodeToRemove,
  Poe2NodeValues,
  Poe2SupportOption,
  Poe2SupportValues,
  Poe2UpgradeLacks,
  Poe2WornSupport
} from '../../../shared/poe2/engine'

export type Rec = Record<string, unknown>
/** One part of a long reading; `values` is null when the engine cannot measure this. */
export type EnginePart<T> = { readonly values: T | null; readonly nextCursor: number | null }

export const asRec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {})
/** An empty Lua table arrives as an object. */
export const asList = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(asRec) : [])
export const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null
const amount = (v: unknown): number => Math.max(0, numOrNull(v) ?? 0)
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : [])
export const numbers = (v: unknown): number[] =>
  Array.isArray(v) ? v.filter((one) => typeof one === 'number') : []

function normalizeGain(raw: unknown): Poe2MeasuredChange['gain'] {
  const gain = asRec(raw)
  return {
    damage: numOrNull(gain.damage),
    hits: numOrNull(gain.hits),
    toughness: numOrNull(gain.toughness),
    minionToughness: numOrNull(gain.minionToughness),
    area: numOrNull(gain.area),
    speed: numOrNull(gain.speed),
    spiritUsed: numOrNull(gain.spiritUsed),
    manaCost: numOrNull(gain.manaCost)
  }
}

export function normalizeChange(raw: unknown): Poe2MeasuredChange {
  const change = asRec(raw)
  const missing = asRec(change.lacks)
  const lacks: Poe2UpgradeLacks = Object.fromEntries(
    (['spirit', 'str', 'dex', 'int'] as const)
      .map((need) => [need, amount(missing[need])] as const)
      .filter(([, value]) => value > 0)
  )
  return {
    gain: normalizeGain(change.gain),
    worse: texts(change.worse),
    lacks: Object.keys(lacks).length > 0 ? lacks : null
  }
}

const normalizeWorn = (raw: Rec): Poe2WornSupport => ({
  index: amount(raw.index),
  gemId: String(raw.gemId ?? ''),
  name: String(raw.name ?? ''),
  gain: normalizeGain(raw.gain),
  seen: raw.seen === true
})

const normalizeOption = (raw: Rec): Poe2SupportOption => ({
  gemId: String(raw.gemId ?? ''),
  name: String(raw.name ?? ''),
  lineage: raw.lineage === true,
  fullyRead: raw.fullyRead === true,
  swaps: asList(raw.swaps).map((swap) => ({ ...normalizeChange(swap), index: amount(swap.index) }))
})

export function normalizeSupportValues(raw: unknown): EnginePart<Poe2SupportValues> {
  const root = asRec(raw)
  if (root.supported !== true) {
    return { values: null, nextCursor: null }
  }
  return {
    values: {
      group: amount(root.group),
      skill: String(root.skill ?? ''),
      minion: root.minion === true,
      worn: asList(root.worn).map(normalizeWorn),
      freeIndex: numOrNull(root.freeIndex),
      supports: asList(root.supports).map(normalizeOption)
    },
    nextCursor: numOrNull(root.nextCursor)
  }
}

export function joinSupportValues(parts: readonly Poe2SupportValues[]): Poe2SupportValues | null {
  const [first] = parts
  return first ? { ...first, supports: parts.flatMap((part) => part.supports) } : null
}

const normalizeNode = (raw: Rec): Poe2NodeToAdd & Poe2NodeToRemove => ({
  ...normalizeChange(raw),
  id: amount(raw.id),
  name: String(raw.name ?? ''),
  kind: raw.kind === 'notable' || raw.kind === 'keystone' ? raw.kind : 'normal',
  stats: texts(raw.stats),
  nodes: numbers(raw.nodes),
  points: amount(raw.points),
  attributePoints: amount(raw.attributePoints),
  fullyRead: raw.fullyRead === true,
  from: numOrNull(raw.from),
  seen: raw.seen === true
})

export const normalizeMeasured = (raw: unknown): Poe2NodeValues['measured'] =>
  raw === 'all-minions' || raw === 'included-skills' ? raw : 'main-skill'

export function normalizeNodeValues(raw: unknown): EnginePart<Poe2NodeValues> {
  const root = asRec(raw)
  return {
    values: {
      measured: normalizeMeasured(root.measured),
      mainSkill: String(root.mainSkill ?? ''),
      minion: root.minion === true,
      pointsUsed: amount(root.pointsUsed),
      mostPoints: amount(root.mostPoints),
      adds: asList(root.adds).map(normalizeNode),
      removes: asList(root.removes).map(normalizeNode)
    },
    nextCursor: numOrNull(root.nextCursor)
  }
}

export function joinNodeValues(parts: readonly Poe2NodeValues[]): Poe2NodeValues | null {
  const [first] = parts
  return first
    ? {
        ...first,
        adds: parts.flatMap((part) => part.adds),
        removes: parts.flatMap((part) => part.removes)
      }
    : null
}

/** Swaps and results come in the same order; one the tree cannot hold is dropped. */
export function normalizeMeasuredSwaps(
  swaps: readonly Poe2NodeSwap[],
  raw: unknown
): readonly Poe2MeasuredNodeSwap[] {
  const results = asList(asRec(raw).results)
  return swaps.flatMap((swap, index) => {
    const result = results[index]
    return result?.holds === true ? [{ ...swap, ...normalizeChange(result) }] : []
  })
}
