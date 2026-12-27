import type { Poe2AnointValue } from '../../../shared/poe2/engine'
import type { FloorModel } from '../../../shared/poe2/upgrades'
import { amounts } from './pob-engine-plan-values'
import {
  asList,
  asRec,
  normalizeChange,
  numOrNull,
  type EnginePart
} from './pob-engine-upgrade-values'

type Numbers = FloorModel['before']

export type CraftOption = {
  readonly name: string
  readonly lines: readonly string[]
  readonly limitKey: string | null
  readonly limit: number
  /** What it alone adds to the empty place; null when the game does not accept it there. */
  readonly delta: Numbers | null
}

export type CraftSlot = {
  readonly slot: string
  /** Open means the person can change what is there without losing something PoB2 does not see. */
  readonly sockets: readonly { readonly open: boolean; readonly now: string | null }[]
  readonly options: readonly CraftOption[]
}

/** Every rune and anointment around one plan, as sums the search can do by itself. */
export type CraftEffects = FloorModel & {
  readonly slots: readonly CraftSlot[]
  /** Without any, the anointment cannot change. */
  readonly anoints: readonly CraftOption[]
  readonly anointNow: string | null
  /** How much of each limit is taken by sockets that stay as they are. */
  readonly used: Numbers
}

const texts = (raw: unknown): string[] => (Array.isArray(raw) ? raw.map(String) : [])

export function normalizeAnointValues(raw: unknown): EnginePart<readonly Poe2AnointValue[]> {
  const root = asRec(raw)
  return {
    values: asList(root.anoints).map(({ name, stats, recipe, gain }) => ({
      name: String(name ?? ''),
      stats: texts(stats),
      recipe: texts(recipe),
      gain: normalizeChange({ gain }).gain
    })),
    nextCursor: numOrNull(root.nextCursor)
  }
}

function deltaOf(before: Numbers, after: Numbers): Numbers {
  const names = new Set([...Object.keys(before), ...Object.keys(after)])
  return Object.fromEntries(
    [...names].flatMap((name) => {
      const by = (after[name] ?? 0) - (before[name] ?? 0)
      return Math.abs(by) > 1e-9 ? [[name, by] as const] : []
    })
  )
}

/** The first part describes the places; all of them bring numbers, and the first ones are of the
 *  build with every place empty. */
export function joinCraftEffects(parts: readonly unknown[]): CraftEffects | null {
  const [first] = parts.map(asRec)
  const measured = parts.flatMap((part) => {
    const { effects } = asRec(part)
    return Array.isArray(effects) ? effects.map((one) => (one ? amounts(one) : null)) : []
  })
  const [before] = measured
  if (!first || !before) {
    return null
  }
  const option = ({ name, lines, limitKey, limit, effect }: ReturnType<typeof asRec>) => {
    const after = measured[(numOrNull(effect) ?? 0) - 1]
    return {
      name: String(name ?? ''),
      lines: texts(lines),
      limitKey: typeof limitKey === 'string' ? limitKey : null,
      limit: numOrNull(limit) ?? Infinity,
      delta: after ? deltaOf(before, after) : null
    }
  }
  return {
    before,
    floors: amounts(first.floors),
    minion: first.minion === true,
    used: amounts(first.used),
    anoints: asList(first.anoints).map(option),
    anointNow: typeof first.anointNow === 'string' ? first.anointNow : null,
    slots: asList(first.slots).map(({ slot, sockets, options }) => ({
      slot: String(slot ?? ''),
      sockets: asList(sockets).map(({ open, now }) => ({
        open: open === true,
        now: typeof now === 'string' && now !== 'None' ? now : null
      })),
      options: asList(options).map(option)
    }))
  }
}
