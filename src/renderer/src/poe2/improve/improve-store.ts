import { create } from 'zustand'
import type { ImproveState } from '../../../../shared/poe2/improve'

type Improve = {
  readonly state: ImproveState
  /** Null until the person says: then it shows by itself while there is an answer. */
  readonly isOpen: boolean | null
}

export const useImprove = create<Improve>(() => ({ state: { status: 'none' }, isOpen: null }))

const FAILED: ImproveState = { status: 'failed', reason: 'engine-error' }

async function ask(work: () => Promise<ImproveState>): Promise<void> {
  try {
    useImprove.setState({ state: await work() })
  } catch (error) {
    console.error('[poe2] what to improve did not answer', error)
    useImprove.setState({ state: FAILED })
  }
}

export function watchImprove(): () => void {
  const { poe2Improve } = window.api
  const stop = poe2Improve.onChanged((state) => useImprove.setState({ state }))
  void ask(() => poe2Improve.get())
  return stop
}

export function findImprovements(): void {
  // The button is answered at once: main says a moment later whether there is a build to look at.
  const state: ImproveState = {
    status: 'working',
    stage: 'broken',
    since: Date.now(),
    steps: [],
    about: null
  }
  useImprove.setState({ isOpen: true, state })
  void ask(() => window.api.poe2Improve.start())
}
export const stopImproving = (): Promise<void> => ask(() => window.api.poe2Improve.stop())
/** After a step was accepted or undone. */
export const lookAgain = (): Promise<void> => ask(() => window.api.poe2Improve.get())

export const isImproveOpen = ({ state, isOpen }: Improve): boolean =>
  isOpen ??
  (state.status === 'working' ||
    state.status === 'ready' ||
    // Whoever just told of the last piece is asked to look again right there.
    (state.status === 'changed' && state.knowsPieces === true))
