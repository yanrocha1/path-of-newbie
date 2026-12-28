import type {
  Poe2AnointValue,
  Poe2BuildPlan,
  Poe2ItemModValues,
  Poe2MeasuredNodeSwap,
  Poe2NodeSwap,
  Poe2PieceTargetOptions,
  Poe2PieceView,
  Poe2ReadPiece,
  Poe2SupportValues,
  Poe2TreeModel,
  Poe2TreeUpgrades
} from '../../../shared/poe2/engine'
import type { DamageSkill } from '../../../shared/poe2/engine/shown-numbers'
import { nodeSwapCandidates } from '../../../shared/poe2/upgrades'
import { joinCraftEffects, normalizeAnointValues, type CraftEffects } from './pob-engine-crafts'
import { joinItemModValues, normalizeItemModValues } from './pob-engine-mod-values'
import {
  joinPlans,
  joinTreeModel,
  normalizePlans,
  normalizeTreeModel,
  type PlansPart
} from './pob-engine-plan-values'
import {
  joinPieceAffixes,
  nextPieceAffix,
  normalizeReadPieces,
  type PieceAffixes
} from './pob-engine-pieces'
import {
  asRec,
  joinNodeValues,
  joinSupportValues,
  normalizeMeasuredSwaps,
  normalizeNodeValues,
  normalizeSupportValues,
  type EnginePart
} from './pob-engine-upgrade-values'
import type { Poe2EngineRequestBody } from './pob-engine-worker-session'

export type SendToEngine = (body: Poe2EngineRequestBody) => Promise<unknown>
/** Null when the engine cannot measure this. */
export type EngineReading<T> = (send: SendToEngine) => Promise<T | null>

/** The engine answers in short parts so no single call nears the timeout. */
export async function inParts<T>(
  part: (cursor: number) => Promise<EnginePart<T>>,
  join: (parts: readonly T[]) => T | null
): Promise<T | null> {
  const parts: T[] = []
  let cursor: number | null = 1
  while (cursor !== null) {
    const { values, nextCursor }: EnginePart<T> = await part(cursor)
    if (!values) {
      return null
    }
    parts.push(values)
    cursor = nextCursor !== null && nextCursor > cursor ? nextCursor : null
  }
  return join(parts)
}

/** Every mod the worn base accepts. */
export const itemModValues =
  (slot: string): EngineReading<Poe2ItemModValues> =>
  (send) =>
    inParts(
      async (cursor) =>
        normalizeItemModValues(slot, await send({ op: 'modValues', params: { slot, cursor } })),
      joinItemModValues
    )

/** Every support one skill accepts, in each of its places. With `whole`, by what it changes in the
 *  build: a curse, an offering or an aura has no damage of its own. */
export const supportValues =
  (group: number, whole = false): EngineReading<Poe2SupportValues> =>
  (send) =>
    inParts(
      async (cursor) =>
        normalizeSupportValues(
          await send({ op: 'supportValues', params: { group, whole, cursor } })
        ),
      joinSupportValues
    )

async function measureNodeSwaps(
  send: SendToEngine,
  swaps: readonly Poe2NodeSwap[]
): Promise<readonly Poe2MeasuredNodeSwap[]> {
  const params = {
    swaps: swaps.map(({ add, remove }) => ({
      add: add.nodes,
      remove: remove.flatMap(({ nodes }) => nodes)
    }))
  }
  return normalizeMeasuredSwaps(swaps, await send({ op: 'measureNodeSwaps', params }))
}

/** Every passive within reach, every branch that could be given back, and the best pairs of both
 *  measured whole. */
export const treeUpgrades: EngineReading<Poe2TreeUpgrades> = async (send) => {
  const values = await inParts(
    async (cursor) => normalizeNodeValues(await send({ op: 'nodeValues', params: { cursor } })),
    joinNodeValues
  )
  return values && { values, swaps: await measureNodeSwaps(send, nodeSwapCandidates(values)) }
}

/** What PoB2 understands of each text, and where each piece could go. */
export const readPieces = async (
  send: SendToEngine,
  pieces: readonly string[],
  view: Poe2PieceView = {}
): Promise<readonly Poe2ReadPiece[]> =>
  normalizeReadPieces(await send({ op: 'readPieces', params: { pieces, ...view } }), pieces.length)

/** What each passive changes by itself around a plan, for a search to add up. */
export const treeModel =
  (plan: Poe2BuildPlan): EngineReading<Poe2TreeModel> =>
  (send) =>
    inParts(
      async (cursor) =>
        normalizeTreeModel(await send({ op: 'nodeEffects', params: { plan, cursor } })),
      joinTreeModel
    )

/** Every number of the build with a plan, without the effect of each passive. */
export const numbersWith =
  (plan: Poe2BuildPlan, view: Poe2PieceView = {}) =>
  async (send: SendToEngine): Promise<Poe2TreeModel['before']> =>
    (await numbersAndSkill(plan, view)(send)).numbers

/** The same, and the skill its damage is of. */
export const numbersAndSkill =
  (plan: Poe2BuildPlan, view: Poe2PieceView = {}) =>
  async (
    send: SendToEngine
  ): Promise<{ readonly numbers: Poe2TreeModel['before']; readonly skill: DamageSkill }> => {
    const params = { plan, cursor: Number.MAX_SAFE_INTEGER, ...view }
    const raw = await send({ op: 'nodeEffects', params })
    return { numbers: normalizeTreeModel(raw).values?.before ?? {}, skill: skillSaid(raw) }
  }

/** The engine names the skill only when the damage is of one alone. */
export function skillSaid(raw: unknown): DamageSkill {
  const { skill } = asRec(raw)
  return typeof skill === 'string' && skill ? skill : null
}

/** Whole plans against the build in the file; with `group`, by that skill alone. With `base`, each one
 *  also says in `since` what it changes from that other plan. */
export async function measurePlans(
  send: SendToEngine,
  plans: readonly Poe2BuildPlan[],
  {
    group,
    base,
    ...view
  }: Poe2PieceView & {
    readonly group?: number | undefined
    readonly base?: Poe2BuildPlan
  } = {}
): Promise<PlansPart | null> {
  const parts: PlansPart[] = []
  let done = 0
  do {
    const left = plans.slice(done)
    const params = {
      plans: left,
      ...(group === undefined ? {} : { group }),
      ...(base ? { base } : {}),
      ...view
    }
    const { values } = normalizePlans(left, await send({ op: 'measurePlans', params }))
    if (!values || (values.plans.length === 0 && left.length > 0)) {
      return null
    }
    parts.push(values)
    done += values.plans.length
  } while (done < plans.length)
  return joinPlans(parts)
}

export async function rawParts(
  ask: (cursor: number) => Promise<unknown>
): Promise<readonly unknown[]> {
  const parts: unknown[] = []
  let cursor: number | null = 1
  while (cursor !== null) {
    const part = await ask(cursor)
    parts.push(part)
    cursor = nextPieceAffix(part, cursor)
  }
  return parts
}

/** What each mod adds to a bare piece, in every place of the build. */
export const pieceAffixes =
  (options: Pick<Poe2PieceTargetOptions, 'great' | 'breachTree'>): EngineReading<PieceAffixes> =>
  async (send) =>
    joinPieceAffixes(
      await rawParts((cursor) =>
        send({
          op: 'pieceAffixes',
          params: { great: options.great ?? false, breachTree: options.breachTree, cursor }
        })
      )
    )

/** Every passive an amulet may be anointed with, by the main skill alone: only to choose which ones
 *  to measure. */
export const anointValues: EngineReading<readonly Poe2AnointValue[]> = (send) =>
  inParts(
    async (cursor) => normalizeAnointValues(await send({ op: 'anointValues', params: { cursor } })),
    (parts) => parts.flat()
  )

/** What each rune and anointment changes around a plan, from every place empty. With `only`, the runes
 *  of the other slots stay as they are. */
export const craftEffects =
  (
    plan: Poe2BuildPlan,
    options: {
      readonly rare: boolean
      readonly anoints: readonly string[]
      readonly only?: string | undefined
    }
  ): EngineReading<CraftEffects> =>
  async (send) =>
    joinCraftEffects(
      await rawParts((cursor) => send({ op: 'craftEffects', params: { plan, ...options, cursor } }))
    )
