import {
  carriedOver,
  mustNotBeLost,
  type AcceptedSwap,
  type Exchange
} from '../../../shared/poe2/chat/carried-over'
import { swapWords } from '../../../shared/poe2/plan/plan-told'
import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { SwapDesk } from '../swap/swap-desk'

let desk: Pick<SwapDesk, 'acceptedNow'> | null = null

export function tellSwapsFrom(source: Pick<SwapDesk, 'acceptedNow'>): void {
  desk = source
}

/** Where the parts of a summary come from. */
export type CarryOverSources = {
  readonly readSaid: (sessionId: string) => Promise<readonly Exchange[]>
  readonly readSwaps: (sessionIds: readonly string[]) => Promise<readonly AcceptedSwap[]>
}

const LIVE_SOURCES: CarryOverSources = {
  readSaid: async (sessionId) =>
    (await getStructuredAgentSessionHost()?.conversationOutline(sessionId))?.entries ?? [],
  readSwaps: async (sessionIds) =>
    ((await desk?.acceptedNow()) ?? [])
      // A swap is named by its conversation and the answer that suggested it.
      .filter(({ id }) => sessionIds.some((sessionId) => id.includes(`:${sessionId}/`)))
      .map(({ card }) => swapWords(card))
      .toReversed()
}

/** What a conversation is told after its program shortened it, or when it goes on from another one.
 *  `before` holds the conversations it goes on from, the nearest first. */
export function carryOverReader({ readSaid, readSwaps }: CarryOverSources = LIVE_SOURCES): {
  readonly fromBefore: (before: readonly string[]) => Promise<string | null>
  readonly keepsakes: (
    sessionId: string,
    before: readonly string[],
    /** It says by itself what the person asked to remember, without what they erased from it. */
    hasNotebook?: boolean
  ) => Promise<string | null>
} {
  // A deleted conversation cannot be read, and what is left still helps.
  const said = async (sessionIds: readonly string[]): Promise<readonly Exchange[]> =>
    (await Promise.all(sessionIds.map((id) => readSaid(id).catch(() => [])))).flat()
  return {
    fromBefore: async (before) => carriedOver(await said(before.toReversed())),
    keepsakes: async (sessionId, before, hasNotebook = false) =>
      mustNotBeLost(
        hasNotebook ? [] : await said([...before.toReversed(), sessionId]),
        await readSwaps([sessionId, ...before]).catch(() => [])
      )
  }
}
