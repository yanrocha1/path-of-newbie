import { create } from 'zustand'
import type { LevelingPlan, Poe2LevelingApi } from '../../../../shared/poe2/leveling'

type LevelingStore = {
  /** Of the build on the screens; null without one. */
  readonly plan: LevelingPlan | null
  /** Main answered at least once. */
  readonly isRead: boolean
  /** The last mark was not kept. */
  readonly failed: boolean
}

export const useLeveling = create<LevelingStore>(() => ({
  plan: null,
  isRead: false,
  failed: false
}))

let asked = 0
let reading: Promise<void> = Promise.resolve()

const readLeveling = (): Promise<void> => (reading = read(++asked))

async function read(turn: number): Promise<void> {
  try {
    const plan = await window.api.poe2Leveling.get()
    // An answer asked for earlier may come later, and tells of what already changed.
    if (turn !== asked) {
      return reading
    }
    useLeveling.setState({ plan, isRead: true })
  } catch (error) {
    console.error('[poe2] the leveling did not answer', error)
    useLeveling.setState({ isRead: true })
  }
}

export function watchLeveling(): () => void {
  const stop = window.api.poe2Leveling.onChanged(() => void readLeveling())
  void readLeveling()
  return stop
}

let changing: Promise<unknown> = Promise.resolve()

/** One at a time: two that cross could leave the first one kept. */
async function change(ask: (api: Poe2LevelingApi) => Promise<boolean>): Promise<void> {
  let kept = false
  const turn = changing.then(() => ask(window.api.poe2Leveling))
  changing = turn.catch(() => {})
  try {
    kept = await turn
  } catch (error) {
    console.error('[poe2] the leveling was not marked', error)
  }
  useLeveling.setState({ failed: !kept })
  if (kept) {
    await readLeveling()
  }
}

/** The one way to mark a step, in every screen that shows it. */
export const markStep = (step: string, done: boolean): Promise<void> =>
  change((api) => api.mark(step, done))

/** Asked for and not told back yet. */
const wanted = new Map<string, { readonly done: boolean }>()

/** Marks it or takes the mark back, by what was pressed last and not by what still shows. */
export async function toggleStep(step: string, shownDone: boolean): Promise<void> {
  const mine = { done: !(wanted.get(step)?.done ?? shownDone) }
  wanted.set(step, mine)
  await markStep(step, mine.done)
  if (wanted.get(step) === mine) {
    wanted.delete(step)
  }
}

export const chooseOption = (step: string, option: string | null): Promise<void> =>
  change((api) => api.choose(step, option))

/** Whether they took every bonus up to their level; null takes a yes back. */
export const sayTookAll = (all: boolean | null): Promise<void> => change((api) => api.tookAll(all))

/** The app's own, from the build, or back to the one the AI wrote. */
export const showOwnLeveling = (own: boolean): Promise<void> => change((api) => api.useOwn(own))
