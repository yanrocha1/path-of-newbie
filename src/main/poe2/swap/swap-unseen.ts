import type { Poe2SupportSwapParams } from '../../../shared/poe2/engine'
import type { SendToEngine } from '../engine/pob-engine-readings'
import { normalizeSupportValues } from '../engine/pob-engine-upgrade-values'
import type { SwapTrial } from './swap-engine'

/** What the numbers of a swap do not show, taken from the engine's measuring of upgrades. */
export type SwapUnseen = {
  /** How much more each use costs in mana (0.2 = 20% more); null when it was not measured. */
  readonly manaCost: number | null
  /** The sides with a support whose effect Path of Building reads only in part, or not at all. */
  readonly unread: readonly ('out' | 'in')[]
}

const NOTHING: SwapUnseen = { manaCost: null, unread: [] }

async function ofSupport(
  send: SendToEngine,
  { group, index, gemId }: Poe2SupportSwapParams
): Promise<SwapUnseen> {
  const unread: ('out' | 'in')[] = []
  // The list comes in parts, and the gem is in one of them.
  for (let cursor: number | null = 1; cursor !== null;) {
    const { values, nextCursor } = normalizeSupportValues(
      await send({ op: 'supportValues', params: { group, whole: false, cursor } })
    )
    if (!values) {
      return NOTHING
    }
    if (cursor === 1) {
      const leaving = values.worn.find((support) => support.index === index)
      if (leaving && !leaving.seen) {
        unread.push('out')
      }
      if (gemId === undefined) {
        // It is measured as what it adds to the skill without it.
        const added = leaving?.gain.manaCost ?? null
        return { manaCost: added === null ? null : 1 / (1 + added) - 1, unread }
      }
    }
    const entering = values.supports.find((support) => support.gemId === gemId)
    if (entering) {
      return {
        manaCost: entering.swaps.find((swap) => swap.index === index)?.gain.manaCost ?? null,
        unread: entering.fullyRead ? unread : [...unread, 'in']
      }
    }
    cursor = nextCursor !== null && nextCursor > cursor ? nextCursor : null
  }
  // The engine leaves out a support that changes no number of its own.
  return { manaCost: null, unread: [...unread, 'in'] }
}

type Measured = { results?: { holds?: unknown; gain?: { manaCost?: unknown } }[] } | null

async function ofPoints(
  send: SendToEngine,
  { add, remove }: NonNullable<SwapTrial['points']>
): Promise<SwapUnseen> {
  // A point that leaves and comes back on the new way does not change.
  const swap = {
    add: add.filter((id) => !remove.includes(id)),
    remove: remove.filter((id) => !add.includes(id))
  }
  const measured = (await send({
    op: 'measureNodeSwaps',
    params: { swaps: [swap] }
  })) as Measured
  const [result] = measured?.results ?? []
  const manaCost = result?.holds === true ? result.gain?.manaCost : null
  return { ...NOTHING, manaCost: typeof manaCost === 'number' ? manaCost : null }
}

/** Never stops a swap: what cannot be measured is shown as not informed. */
export const readUnseen =
  ({ steps, points }: SwapTrial) =>
  async (send: SendToEngine): Promise<SwapUnseen> => {
    const [step] = steps
    try {
      return points
        ? await ofPoints(send, points)
        : step?.op === 'support'
          ? await ofSupport(send, step.params)
          : NOTHING
    } catch (error) {
      console.error('[poe2] what the swap does not show was not measured', error)
      return NOTHING
    }
  }
