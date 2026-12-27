import { ipcMain } from 'electron'
import { isPointClick, isRoomSaid, POE2_LIVE_CHANNELS } from '../../../shared/poe2/live'
import { readLevelDone } from '../../../shared/poe2/live/level-news'
import type { Poe2BuildStore } from '../build/build-store'
import type { LiveDesk } from './live-desk-type'
import { onlyApp, quietly } from './live-ipc-guards'
import { isCount } from './said-count'

/** What the person says of their own character. */
export function registerPersonSays(
  desk: Pick<
    LiveDesk,
    'correct' | 'mark' | 'undoMark' | 'sayRoom' | 'levelDone' | 'state' | 'who' | 'playing'
  >,
  store: Pick<Poe2BuildStore, 'listKept'>,
  /** They said it is the very one already shown: only the copied item, which asked, is to hear of it. */
  confirmed: (character: string) => void
): void {
  ipcMain.handle(POE2_LIVE_CHANNELS.playing, async (event, raw: unknown) => {
    onlyApp(event)
    const kept = await store.listKept()
    if (!kept.some(({ id }) => id === raw)) {
      throw new Error('Blocked by Path of Newbie: invalid kept build')
    }
    const before = desk.who()
    await quietly(desk.playing(String(raw), kept, 'answer'))
    const now = desk.who()
    if (before.is === 'character' && now.is === 'character' && before.key === now.key) {
      confirmed(now.key)
    }
    return desk.state()
  })

  // The screens may say one number of the person, and nothing else goes in here.
  ipcMain.handle(POE2_LIVE_CHANNELS.correct, async (event, raw: unknown) => {
    onlyApp(event)
    if (raw !== null && !isCount(raw)) {
      throw new Error('Blocked by Path of Newbie: invalid number of points')
    }
    await quietly(desk.correct(raw))
    return desk.state()
  })

  ipcMain.handle(POE2_LIVE_CHANNELS.mark, async (event, raw: unknown) => {
    onlyApp(event)
    if (!isPointClick(raw)) {
      throw new Error('Blocked by Path of Newbie: invalid point')
    }
    await quietly(desk.mark(raw))
    return desk.state()
  })

  ipcMain.handle(POE2_LIVE_CHANNELS.sayRoom, async (event, raw: unknown) => {
    onlyApp(event)
    if (!isRoomSaid(raw)) {
      throw new Error('Blocked by Path of Newbie: invalid number of points in a set')
    }
    await quietly(desk.sayRoom(raw))
    return desk.state()
  })

  ipcMain.handle(POE2_LIVE_CHANNELS.undoMark, async (event, raw: unknown) => {
    onlyApp(event)
    if (typeof raw !== 'string') {
      throw new Error('Blocked by Path of Newbie: invalid character')
    }
    await quietly(desk.undoMark(raw))
    return desk.state()
  })

  ipcMain.handle(POE2_LIVE_CHANNELS.levelDone, async (event, raw: unknown) => {
    onlyApp(event)
    const did = readLevelDone(raw)
    if (!did) {
      throw new Error('Blocked by Path of Newbie: invalid mark')
    }
    await quietly(desk.levelDone(did))
    return desk.state()
  })
}
