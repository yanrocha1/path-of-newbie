import type { FileAnswer } from '../game-files/game-files'
import { stopSignal } from './stop-signal'
import type { TradeMarket } from './trade-market'

export type TradeToolRunner = (tool: string, args: unknown) => Promise<FileAnswer>

type Tools = TradeToolRunner & { readonly market?: TradeMarket }
let current: Tools | null = null
/** What each conversation still waits for. */
const asked = new Map<string, Set<AbortController>>()

export function setTradeTools(run: Tools | null): void {
  current = run
}

/** The person's Stop: the answer ends now, and the site is asked nothing more for it. */
export const stopTradeTools = (sessionId: string): void =>
  asked.get(sessionId)?.forEach((call) => call.abort())

/** Null in a version of the app that never asks the trade site. */
export const tradeMarket = (): TradeMarket | null => current?.market ?? null

/** What each AI's own door calls. Null in a version of the app that never asks the trade site. */
export async function runTradeTool(
  tool: string,
  args: unknown,
  sessionId: string
): Promise<FileAnswer> {
  const run = current
  if (!run) {
    return { text: 'This app cannot look at the trade site now.', ok: false }
  }
  const call = new AbortController()
  const calls = asked.get(sessionId) ?? new Set()
  asked.set(sessionId, calls.add(call))
  const stopped = new Promise<FileAnswer>((resolve) => {
    call.signal.addEventListener('abort', () =>
      resolve({ text: 'The player pressed Stop. Do not go on with it.', ok: false })
    )
  })
  try {
    return await Promise.race([stopSignal.run(call.signal, () => run(tool, args)), stopped])
  } finally {
    calls.delete(call)
    if (calls.size === 0) {
      asked.delete(sessionId)
    }
  }
}
