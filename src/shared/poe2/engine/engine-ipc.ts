import type { Poe2TreeVersion } from '../build'
import type { Poe2CompactTree } from '../tree'
import type { Poe2CheckUp } from './check-up'
import type { Poe2CalculatedStats, Poe2NodeSwapParams, Poe2PhaseSelection } from './engine-types'
import type { Poe2ItemSwapParams } from './piece-swaps'
import type { Poe2GemGain } from './gem-upgrades'
import type { Poe2PieceWishesRequest, Poe2WishesOfPiece } from './piece-wishes'
import type { Poe2PhaseReading } from './upgrade-values'

export const POE2_ENGINE_CHANNELS = {
  getCalculated: 'poe2-engine:get-calculated',
  selectPhase: 'poe2-engine:select-phase',
  swapItem: 'poe2-engine:swap-item',
  swapNode: 'poe2-engine:swap-node',
  undo: 'poe2-engine:undo',
  numbersAt: 'poe2-engine:numbers-at',
  checkUp: 'poe2-engine:check-up',
  pieceWishes: 'poe2-engine:piece-wishes',
  gemGains: 'poe2-engine:gem-gains',
  stopGemGains: 'poe2-engine:stop-gem-gains',
  getTreeData: 'poe2-engine:get-tree-data',
  changed: 'poe2-engine:changed'
} as const

export type Poe2EngineUnavailableReason =
  | 'no-build'
  | 'low-memory'
  | 'engine-disabled'
  | 'timeout'
  | 'engine-error'

export type Poe2PhaseCalculationResult =
  | {
      readonly status: 'calculated'
      readonly phaseKey: string
      readonly stats: Poe2CalculatedStats
      readonly fromCache: boolean
      readonly summaryKey?: string
    }
  | {
      readonly status: 'not-calculated'
      readonly phaseKey: string
      readonly reason: Poe2EngineUnavailableReason
    }

export function isPoe2PhaseCalculationResult(value: unknown): value is Poe2PhaseCalculationResult {
  if (!value || typeof value !== 'object') {
    return false
  }
  const candidate = value as Partial<Poe2PhaseCalculationResult>
  if (typeof candidate.phaseKey !== 'string') {
    return false
  }
  if (candidate.status === 'calculated') {
    return (
      typeof candidate.stats === 'object' &&
      candidate.stats !== null &&
      candidate.stats.kind === 'calculated-now' &&
      candidate.stats.calculatedNow === true
    )
  }
  return candidate.status === 'not-calculated' && typeof candidate.reason === 'string'
}

export type Poe2EngineApi = {
  getCalculated: () => Promise<Poe2PhaseCalculationResult>
  selectPhase: (selection: Poe2PhaseSelection) => Promise<Poe2PhaseCalculationResult>
  swapItem: (params: Poe2ItemSwapParams) => Promise<Poe2PhaseCalculationResult>
  swapNode: (params: Poe2NodeSwapParams) => Promise<Poe2PhaseCalculationResult>
  undo: () => Promise<Poe2PhaseCalculationResult>
  /** The numbers of another stage, or of its other weapons; changes nothing on the screens. */
  numbersAt: (selection: Poe2PhaseSelection) => Promise<Poe2PhaseReading<Poe2CalculatedStats>>
  /** What the build lacks in the stage last selected; changes no number on the screen. */
  checkUp: () => Promise<Poe2PhaseReading<Poe2CheckUp>>
  /** What to look for in one worn piece. Asking about another piece stops the one before. */
  pieceWishes: (asked: Poe2PieceWishesRequest) => Promise<Poe2PhaseReading<Poe2WishesOfPiece>>
  /** What one level of each skill gem gives, in the stage last selected. */
  gemGains: () => Promise<Poe2PhaseReading<readonly Poe2GemGain[]>>
  /** The person left the gems: the engine is free for the rest. */
  stopGemGains: () => Promise<void>
  getTreeData: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
  onChanged: (callback: (result: Poe2PhaseCalculationResult) => void) => () => void
}
