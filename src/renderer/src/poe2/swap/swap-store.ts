import { useMemo } from 'react'
import { create } from 'zustand'
import type {
  SwapAnswer,
  SwapCard,
  SwapRefusal,
  SwapRequest,
  WindowRefusal
} from '../../../../shared/poe2/swap'
import type { HighlightTarget } from '../../../../shared/poe2/highlight-targets'
import { changingBuild, useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { usePlans } from '../plan/plan-store'
import type { PersonItem } from './person-item'

export type SwapRefused = Extract<SwapAnswer, { status: 'refused' }>

export type ShownSwap = {
  answer: SwapAnswer | null
  /** What went wrong with the last button; the card stays. */
  problem: SwapRefusal | null
  busy: 'calculating' | 'saving' | null
  /** What the person pasted after the item, which the card does not count. */
  left?: readonly string[]
  /** Accepted, and then the build came again from its file: without this swap, or with it. Either
   *  way it cannot be undone here any more. */
  later?: 'gone' | 'saved'
}

/** Every card of the open conversations, by its id. */
export const useSwaps = create<Readonly<Record<string, ShownSwap>>>(() => ({}))

function show(id: string, change: Partial<ShownSwap>): void {
  useSwaps.setState((all) => ({
    [id]: { ...(all[id] ?? { answer: null, problem: null, busy: null }), ...change }
  }))
}

const failed: SwapRefused = { status: 'refused', reason: 'engine-error' }

async function ask(work: () => Promise<SwapAnswer>): Promise<SwapAnswer> {
  try {
    return await work()
  } catch (error) {
    console.error('[poe2] the swap was not answered', error)
    return failed
  }
}

/** The AI hears with the next message why there was no card. */
export function tellRefused(id: string, reason: WindowRefusal): void {
  void window.api.poe2Swap
    .refused(id, reason)
    .catch((error: unknown) => console.error('[poe2] the AI was not told of the refusal', error))
}

export type SwapQuestion = Omit<SwapRequest, 'id' | 'itemText'> & {
  /** Finds the item's text, only when there is one to find. */
  itemText?: () => Promise<PersonItem>
}

/** Works out a card. Another attribute keeps the old card on the screen until the new one is ready. */
export async function checkSwap(id: string, question: SwapQuestion): Promise<void> {
  if (useSwaps.getState()[id]?.busy) {
    return
  }
  show(id, { busy: 'calculating', problem: null, later: undefined })
  const { suggestion, attribute, calculate, itemText } = question
  let left: readonly string[] = []
  const answer = await ask(async () => {
    const api = window.api.poe2Swap
    // An accepted item needs no text any more, so its message may be gone.
    const kept = itemText
      ? await api.check({ id, suggestion, attribute, itemText: null, calculate: false })
      : null
    if (kept && (kept.status !== 'refused' || !calculate || kept.reason !== 'not-kept')) {
      return kept
    }
    const item = itemText ? await itemText() : null
    if (item && 'problem' in item) {
      tellRefused(id, item.problem)
      return { status: 'refused', reason: item.problem }
    }
    left = item?.left ?? []
    return api.check({ id, suggestion, attribute, itemText: item?.text ?? null, calculate })
  })
  show(id, { answer, left, busy: null })
}

async function decide(id: string, action: 'accept' | 'undo'): Promise<void> {
  if (useSwaps.getState()[id]?.busy) {
    return
  }
  show(id, { busy: 'saving', problem: null })
  const answer = await ask(() => changingBuild(() => window.api.poe2Swap[action](id)))
  show(id, {
    busy: null,
    ...(answer.status === 'refused' ? { problem: answer.reason } : { answer })
  })
}

/** The build came again from its file, without the swaps in `gone`. */
export function tellSwapsOfNewBuild(gone: readonly string[]): void {
  for (const [id, { answer, later }] of Object.entries(useSwaps.getState())) {
    if (answer?.status === 'accepted' && !later) {
      show(id, { problem: null, later: gone.includes(id) ? 'gone' : 'saved' })
    }
  }
}

export const acceptSwap = (id: string): Promise<void> => decide(id, 'accept')
export const undoSwap = (id: string): Promise<void> => decide(id, 'undo')

/** The pieces the right side lights for a card: a step of a plan may touch several places. */
export function swapTargets(card: SwapCard): readonly HighlightTarget[] {
  const target = swapTarget(card)
  return card.places ?? (target ? [target] : [])
}

/** The one of a card with a single swap. */
export function swapTarget(card: SwapCard): HighlightTarget | null {
  if (card.slot) {
    return `item:${card.slot}`
  }
  if (card.skill) {
    return `gem:${card.skill.gem}`
  }
  return card.points?.node ? `tree:${card.points.node}` : null
}

const NOWHERE: readonly HighlightTarget[] = []

/** Empty for a card that was undone or refused, or of another build than the one on the screen. A
 *  plan lights the step to take. */
export function useSwapTargets(id: string | null): readonly HighlightTarget[] {
  const showsBuild = usePoe2Preferences((state) => state.character === 'build')
  const shown = useBuild((state) => state.told?.key)
  const answer = useSwaps((all) => (id === null ? undefined : all[id]?.answer))
  const plan = usePlans((all) => (id === null ? undefined : all[id]?.state))
  return useMemo(() => {
    if (!showsBuild) {
      return NOWHERE
    }
    if (plan?.status === 'ready') {
      const step = plan.steps[plan.taken]
      return step && plan.place === 'here' && plan.build === shown ? swapTargets(step) : NOWHERE
    }
    if (answer?.status === 'refused') {
      return answer.node === undefined ? NOWHERE : [`tree:${answer.node}`]
    }
    return (answer?.status === 'ready' || answer?.status === 'accepted') && answer.build === shown
      ? swapTargets(answer.card)
      : NOWHERE
  }, [answer, plan, showsBuild, shown])
}

/** Names an answer's card. */
export function swapIdOf(conversation: string, answerId: string): string {
  return `${conversation}/${answerId}`.replace(/[^\w:/.-]/g, '-').slice(-300)
}
