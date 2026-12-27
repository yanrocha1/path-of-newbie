import type {
  Poe2BuildPlan,
  Poe2MeasuredPlan,
  Poe2NodeValues,
  Poe2PlanAttribute,
  Poe2TreeModel,
  Poe2TreeModelNode,
  Poe2UpgradeMends
} from '../../../shared/poe2/engine'
import {
  asList,
  asRec,
  normalizeChange,
  normalizeMeasured,
  numOrNull,
  numbers,
  type EnginePart,
  type Rec
} from './pob-engine-upgrade-values'

export type PlansPart = {
  readonly measured: Poe2NodeValues['measured']
  readonly minion: boolean
  /** The skills whose damage counts, by their place in the file. */
  readonly counted: readonly number[]
  /** The other skills in use, such as curses, offerings and auras. */
  readonly helpers: readonly number[]
  /** Skills that hit, and whose damage the build does not count. */
  readonly hitting: readonly number[]
  /** Null for a plan the game would not accept. */
  readonly plans: readonly (Poe2MeasuredPlan | null)[]
}

const ATTRIBUTES: readonly Poe2PlanAttribute[] = ['Strength', 'Dexterity', 'Intelligence']

const sinceOf = (raw: Rec) => ({ ...normalizeChange(raw), short: amounts(raw.short) })

export const mendsOf = (raw: Rec): Poe2UpgradeMends =>
  Object.fromEntries(
    (['spirit', 'str', 'dex', 'int'] as const).flatMap((need) => {
      const { was, left } = asRec(raw[need])
      return typeof was === 'number' && typeof left === 'number' ? [[need, { was, left }]] : []
    })
  )

/** The engine answers for as many of `plans` as it had time for. */
export function normalizePlans(
  plans: readonly Poe2BuildPlan[],
  raw: unknown
): EnginePart<PlansPart> {
  const root = asRec(raw)
  return {
    values: {
      measured: normalizeMeasured(root.measured),
      minion: root.minion === true,
      counted: numbers(root.counted),
      helpers: numbers(root.helpers),
      hitting: numbers(root.hitting),
      plans: asList(root.results).map((result, at) =>
        result.holds === true
          ? {
              ...normalizeChange(result),
              plan: plans[at],
              short: amounts(result.short),
              ...(Array.isArray(result.better) ? { better: result.better.map(String) } : {}),
              ...(result.mends ? { mends: mendsOf(asRec(result.mends)) } : {}),
              ...(result.since ? { since: sinceOf(asRec(result.since)) } : {})
            }
          : null
      )
    },
    nextCursor: numOrNull(root.nextCursor)
  }
}

export function joinPlans(parts: readonly PlansPart[]): PlansPart | null {
  const [first] = parts
  return first ? { ...first, plans: parts.flatMap(({ plans }) => plans) } : null
}

export const amounts = (raw: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(asRec(raw)).flatMap(([name, value]) =>
      typeof value === 'number' && Number.isFinite(value) ? [[name, value] as const] : []
    )
  )

/** Lua counts from one. */
const place = (raw: unknown): number | null => {
  const index = numOrNull(raw)
  return index === null ? null : index - 1
}

function normalizeOptions(raw: unknown): Poe2TreeModelNode['options'] {
  const options = asRec(raw)
  const [Strength, Dexterity, Intelligence] = ATTRIBUTES.map((name) => place(options[name]))
  return Strength === null || Dexterity === null || Intelligence === null
    ? null
    : { Strength, Dexterity, Intelligence }
}

const normalizeNode = (raw: Rec): Poe2TreeModelNode => ({
  id: numOrNull(raw.id) ?? 0,
  name: String(raw.name ?? ''),
  kind: String(raw.kind ?? ''),
  taken: raw.taken === true,
  set: raw.set === 'main' || raw.set === 'other' ? raw.set : 'both',
  links: numbers(raw.links),
  loose: raw.loose === true,
  free: raw.free === true,
  attribute: ATTRIBUTES.find((name) => name === raw.attribute) ?? null,
  options: normalizeOptions(raw.options),
  effect: place(raw.effect)
})

export function normalizeTreeModel(raw: unknown): EnginePart<Poe2TreeModel> {
  const root = asRec(raw)
  return {
    values: {
      nodes: asList(root.nodes).map(normalizeNode),
      effects: asList(root.effects).map((effect) => ({
        delta: amounts(effect.delta),
        hidden: effect.hidden === true
      })),
      before: amounts(root.before),
      floors: amounts(root.floors),
      minion: root.minion === true,
      mostSetPoints: numOrNull(root.mostSetPoints) ?? 0
    },
    nextCursor: numOrNull(root.nextCursor)
  }
}

export function joinTreeModel(parts: readonly Poe2TreeModel[]): Poe2TreeModel | null {
  const [first] = parts
  return first ? { ...first, effects: parts.flatMap(({ effects }) => effects) } : null
}
