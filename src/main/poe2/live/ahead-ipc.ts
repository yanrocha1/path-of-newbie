import { ipcMain } from 'electron'
import {
  NOTHING_AHEAD,
  POE2_LIVE_CHANNELS,
  type AheadWhere,
  type LiveAhead
} from '../../../shared/poe2/live'
import { onlyApp, quietly } from './live-ipc-guards'
import type { Ahead, lookAhead } from './look-ahead'

/** What the build will ask of the person. The screens ask with nothing, and the same person gets the
 *  same answer without measuring again. */
export function registerAhead(of: {
  readonly ahead: ReturnType<typeof lookAhead>
  /** Null while the build on the screens is not the one being played. */
  readonly asked: () => Promise<Ahead | null>
  /** A stage of the build may be in the engine now, in place of the person. */
  readonly measured: () => void
  /** Somebody waits for the answer. */
  readonly hurry: () => void
}): void {
  let last: { readonly key: string; readonly answer: Promise<LiveAhead | null> } | null = null
  const read = async (): Promise<{ who: Ahead; answer: LiveAhead | null } | null> => {
    const who = await of.asked()
    if (!who) {
      return null
    }
    const { own, name } = who
    const key = JSON.stringify([
      name,
      own.stage,
      own.level,
      own.points?.taken ?? null,
      own.pieces,
      own.rewards
    ])
    if (last?.key !== key) {
      const mine = { key, answer: of.ahead.ahead(who) }
      last = mine
      const forget = (): void => void (last = last === mine ? null : last)
      // What could not be measured now may be in a moment.
      mine.answer.then((found) => (found ? undefined : forget()), forget).finally(of.measured)
    }
    return { who, answer: await last.answer }
  }
  ipcMain.handle(POE2_LIVE_CHANNELS.ahead, async (event): Promise<LiveAhead | null> => {
    onlyApp(event)
    const found = await quietly(read())
    return found ? found.answer : NOTHING_AHEAD
  })

  let looking: AbortController | null = null
  ipcMain.handle(POE2_LIVE_CHANNELS.whereToGet, async (event): Promise<AheadWhere> => {
    onlyApp(event)
    looking?.abort()
    const { signal } = (looking = new AbortController())
    of.hurry()
    const found = await quietly(read())
    if (!found?.answer?.next) {
      return { of: null, rows: [], ...(found?.answer === null && { missed: true }) }
    }
    return quietly(of.ahead.where(found.who, found.answer.next, signal))
  })
}
