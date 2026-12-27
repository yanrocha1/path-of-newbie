import { useEffect } from 'react'
import { create } from 'zustand'
import type { PlanDecision, PlanState, PlanSuggestion } from '../../../../shared/poe2/plan'
import type { SwapRefusal } from '../../../../shared/poe2/swap'
import { changingBuild, useBuild } from '../build/current-build'

export type ShownPlan = {
  /** Null until the app's main process says what it has. */
  readonly state: PlanState | null
  /** What went wrong with the last button; the card stays. */
  readonly problem: SwapRefusal | null
  readonly busy: 'accepting' | 'undoing' | null
}

const NEW: ShownPlan = { state: null, problem: null, busy: null }

/** Every plan of the open conversations, by its id. */
export const usePlans = create<Readonly<Record<string, ShownPlan>>>(() => ({}))

function show(id: string, change: Partial<ShownPlan>): void {
  usePlans.setState((all) => ({ [id]: { ...(all[id] ?? NEW), ...change } }))
}

const failed: PlanState = { status: 'stopped', reason: 'engine-error' }

async function ask(id: string, work: () => Promise<PlanState>): Promise<PlanState> {
  try {
    const state = await work()
    show(id, { state })
    return state
  } catch (error) {
    console.error('[poe2] the plan was not answered', error)
    show(id, { state: failed })
    return failed
  }
}

export function startPlan(id: string, wanted: PlanSuggestion): void {
  show(id, { problem: null })
  void ask(id, () => window.api.poe2Plan.start({ id, wanted }))
}

export function cancelPlan(id: string): void {
  void ask(id, () => window.api.poe2Plan.cancel(id))
}

/** Shows what is kept of a plan and, for an answer that has just come, begins it. */
export async function openPlan(id: string, wanted: PlanSuggestion | null): Promise<void> {
  const state = await ask(id, () => window.api.poe2Plan.get(id))
  if (state.status === 'none' && wanted) {
    startPlan(id, wanted)
  }
}

async function decide(
  id: string,
  busy: NonNullable<ShownPlan['busy']>,
  act: () => Promise<PlanDecision>
): Promise<void> {
  if (usePlans.getState()[id]?.busy) {
    return
  }
  show(id, { busy, problem: null })
  try {
    const { state, refused } = await changingBuild(act)
    show(id, { state, problem: refused, busy: null })
  } catch (error) {
    console.error('[poe2] the step was not taken', error)
    show(id, { problem: 'engine-error', busy: null })
  }
}

export const acceptStep = (id: string, step: number): Promise<void> =>
  decide(id, 'accepting', () => window.api.poe2Plan.accept(id, step))
export const undoStep = (id: string, step: number): Promise<void> =>
  decide(id, 'undoing', () => window.api.poe2Plan.undo(id, step))

/** Follows the news of a plan on the screen, and looks again when the build becomes another one. */
export function useFollowedPlan(id: string, isKnown: boolean): void {
  const build = useBuild((state) => state.told?.key)
  useEffect(
    () =>
      window.api.poe2Plan.onChanged((news) => {
        if (news.id === id) {
          show(id, { state: news.state })
        }
      }),
    [id]
  )
  useEffect(() => {
    if (isKnown && !usePlans.getState()[id]?.busy) {
      void ask(id, () => window.api.poe2Plan.get(id))
    }
    // Only another build asks again; the plan's own changes come as news.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, id])
}
