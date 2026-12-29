import { ipcMain } from 'electron'
import { isLiveAnswer, POE2_LIVE_CHANNELS } from '../../../shared/poe2/live'
import type { createLiveDesk } from './live-desk'
import { onlyApp, quietly } from './live-ipc-guards'

/** What the person says of the following of the game: on or off, whether the AI may know, and the answer
 *  to what the app could not tell. */
export function registerDeskChoices({
  desk,
  ready,
  forgetSeen
}: {
  readonly desk: ReturnType<typeof createLiveDesk>
  readonly ready: Promise<void>
  readonly forgetSeen: () => Promise<unknown>
}): void {
  ipcMain.handle(POE2_LIVE_CHANNELS.get, async (event) => {
    onlyApp(event)
    await ready
    return desk.state()
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.setOn, async (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    // Also when the turning off fails half way: nothing of it may stay.
    await quietly(desk.setOn(raw).finally(() => (raw ? undefined : forgetSeen())))
    return desk.state()
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.setAi, async (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'boolean') {
      throw new Error('Blocked by Path of Newbie: invalid choice')
    }
    await quietly(desk.setAi(raw))
    return desk.state()
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.answer, async (event, raw: unknown) => {
    onlyApp(event)
    if (!isLiveAnswer(raw)) {
      throw new Error('Blocked by Path of Newbie: invalid answer')
    }
    await quietly(desk.answer(raw))
    return desk.state()
  })
}
