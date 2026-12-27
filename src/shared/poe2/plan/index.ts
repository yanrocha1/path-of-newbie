import type { Poe2UnreadReason } from '../engine'
import { isSwapId, type SwapCard, type SwapRefusal } from '../swap'
import { planSuggestion, type PlanSuggestion } from './plan-suggestion'

export * from './plan-suggestion'

export const POE2_PLAN_CHANNELS = {
  start: 'poe2-plan:start',
  cancel: 'poe2-plan:cancel',
  get: 'poe2-plan:get',
  accept: 'poe2-plan:accept',
  undo: 'poe2-plan:undo',
  changed: 'poe2-plan:changed'
} as const

export type PlanRequest = {
  /** Names the plan: the answer that asked for it. */
  readonly id: string
  readonly wanted: PlanSuggestion
}

export type PlanStage = 'searching' | 'splitting' | 'checking'

/** Why there is no plan. `interrupted`: the app closed in the middle of the search. */
export type PlanStop =
  | Poe2UnreadReason
  | 'interrupted'
  | 'nothing-better'
  | 'numbers-differ'
  | 'build-not-supported'

/** Where the build is, beside the plan. `newer-first`: another swap was accepted after a step of it.
 *  `other-build`: it is not the one the plan was made for. */
export type PlanPlace = 'here' | 'newer-first' | 'other-build'

export type PlanState =
  /** Nothing is kept of it. */
  | { readonly status: 'none' }
  | {
      readonly status: 'working'
      readonly stage: PlanStage
      /** When the search began, by this computer's clock. */
      readonly since: number
    }
  | { readonly status: 'stopped'; readonly reason: PlanStop }
  | {
      readonly status: 'ready'
      /** In the order to take them. Each one's numbers are of the build with those before it. */
      readonly steps: readonly SwapCard[]
      /** How many are in the build. */
      readonly taken: number
      readonly place: PlanPlace
      /** Whether the last one taken can still be undone. */
      readonly canUndo: boolean
      /** Changes that alone would hardly be noticed, left out at the end. */
      readonly hidden: number
      /** The key of the build with the steps taken. */
      readonly build: string | null
    }

/** `state` is what is left after the button, done or refused. */
export type PlanDecision = {
  readonly state: PlanState
  readonly refused: SwapRefusal | null
  /** The key of the build it made, so the window knows it from one imported meanwhile. */
  readonly build: string | null
}

export type PlanNews = { readonly id: string; readonly state: PlanState }

export type Poe2PlanApi = {
  start: (request: PlanRequest) => Promise<PlanState>
  cancel: (id: string) => Promise<PlanState>
  get: (id: string) => Promise<PlanState>
  /** `step` is the one on the screen, from 1: another click meanwhile takes nothing twice. */
  accept: (id: string, step: number) => Promise<PlanDecision>
  undo: (id: string, step: number) => Promise<PlanDecision>
  onChanged: (callback: (news: PlanNews) => void) => () => void
}

/** A copy with only what a request has, or null. */
export function planRequest(value: unknown): PlanRequest | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const { id, wanted, ...rest }: Partial<Record<string, unknown>> = { ...value }
  const plan = planSuggestion(wanted)
  return isSwapId(id) && plan && Object.keys(rest).length === 0 ? { id, wanted: plan } : null
}

/** More than any plan has. */
const MOST_STEPS = 100

export function planStepNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MOST_STEPS
    ? value
    : null
}

/** What the history calls each step taken. */
export const planStepId = (id: string, step: number): string => `${id}/step-${step}`

/** The plan a swap of the history is a step of; any other swap is its own name. */
export const planOfStep = (swap: string): string => swap.replace(/\/step-\d+$/, '')
