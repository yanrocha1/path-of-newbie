import { create } from 'zustand'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import type { AgentSessionModelCatalogResult } from '../../../../shared/agent-session/agent-session-wire'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { AiEntry } from '../ai/ai-registry'

const target = structuredAgentSessionTargetForHost(LOCAL_EXECUTION_HOST_ID)

/** Installing the program or signing in ends a read halfway, and what comes back says nothing at
 *  all. Asking again right after is what finds the list; more than this is a list that failed. */
const ASK_AGAIN_MS = [1_000, 2_000, 4_000, 8_000]
const STILL_COMING_MS = 1_000
/** After this the person is told, instead of waiting for a program that may never answer. */
export const GIVE_UP_MS = 60_000

export type ModelList = {
  /** The last list that came; it stays on screen while another is looked for. */
  answer: AgentSessionModelCatalogResult | null
  state: 'looking' | 'listed' | 'missing'
}

/** Shared, so every place that shows the models follows one search. */
export const useModelLists = create<Readonly<Record<string, ModelList>>>(() => ({}))

/** The models depend on the account. */
export const modelListKey = (ai: AiEntry, who: string): string => `${ai.agent}\u0000${who}`

const searches = new Map<string, symbol>()
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function note(key: string, change: Partial<ModelList>): void {
  const known = useModelLists.getState()[key] ?? { answer: null, state: 'looking' }
  useModelLists.setState({ [key]: { ...known, ...change } })
}

/** Nothing here goes on by itself: a search ends with the list, or tells that it did not come. */
export async function lookForModels(ai: AiEntry, who: string, isAsked = false): Promise<void> {
  const key = modelListKey(ai, who)
  if (!target || (searches.has(key) && !isAsked)) {
    return
  }
  const search = Symbol(key)
  searches.set(key, search)
  const isCurrent = (): boolean => searches.get(key) === search
  const missing = (): void => {
    searches.delete(key)
    // An older list is still better than none.
    note(key, { state: useModelLists.getState()[key]?.answer ? 'listed' : 'missing' })
  }
  note(key, { state: 'looking' })
  const giveUp = setTimeout(() => isCurrent() && missing(), GIVE_UP_MS)
  let relist = isAsked
  let misses = 0
  while (isCurrent()) {
    const answer = await callStructuredAgentSession<AgentSessionModelCatalogResult>(
      target,
      'agentSession.modelCatalog',
      // A search the person asked for does not settle for a failure of a moment ago.
      { agent: ai.agent, waitForListing: true, ...(relist ? { relist: true } : {}) }
    ).catch(() => null)
    relist = false
    const isWhole = answer?.listingInProgress !== true
    // One that comes after giving up is still the list, unless another search began.
    if (answer && answer.origin !== 'unknown' && (isCurrent() || !searches.has(key))) {
      note(key, { answer, state: isWhole || !isCurrent() ? 'listed' : 'looking' })
      if (isWhole && isCurrent()) {
        searches.delete(key)
      }
    } else if (isCurrent() && isWhole) {
      const wait = answer?.unavailable ? undefined : ASK_AGAIN_MS[misses++]
      if (wait === undefined) {
        missing()
      } else {
        await pause(wait)
      }
      continue
    }
    if (isCurrent()) {
      await pause(STILL_COMING_MS)
    }
  }
  clearTimeout(giveUp)
}
