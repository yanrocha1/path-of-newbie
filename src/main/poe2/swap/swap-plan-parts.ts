import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2EnginePhaseSnapshot } from '../../../shared/poe2/engine'
import type { SwapCard, SwapRefusal } from '../../../shared/poe2/swap'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { FeltStep } from '../plan/plan-feel'
import type { SupportGems } from './support-gems'
import type { SwapTrial } from './swap-engine'
import type { SwapEdit } from './swap-xml'

export type SwapPlan = SwapTrial & {
  /** The change of the file, once the engine told what else left with it. */
  readonly edit: (
    before: Poe2EnginePhaseSnapshot,
    after: Poe2EnginePhaseSnapshot
  ) => SwapEdit | null
  readonly card: Pick<SwapCard, 'kind' | 'slot' | 'skill' | 'out' | 'in' | 'level' | 'points'>
  /** Read again from the text it makes: by itself the engine picks a choice the person did not make. */
  readonly fromText?: boolean
  /** The support that changes, by the engine's place of its skill. */
  readonly supports?: FeltStep['supports']
  /** The skill that changes, to tell whether the damage shown counts it. */
  readonly counts: { readonly total: boolean; readonly group: number } | null
}

export type Refused = {
  readonly reason: SwapRefusal
  readonly name?: string
  readonly node?: number
}

export type SwapSources = {
  readonly xml: string
  readonly build: Poe2Build
  readonly supports: SupportGems
  readonly tree: Poe2CompactTree | null
}

/** The name is one the game or the build has, never one the AI may have made up. */
export const refused = (reason: SwapRefusal, name?: string, node?: number): Refused => ({
  reason,
  ...(name === undefined ? {} : { name }),
  ...(node === undefined ? {} : { node })
})

export const same = (one: string, other: string): boolean =>
  one.toLowerCase() === other.toLowerCase()
