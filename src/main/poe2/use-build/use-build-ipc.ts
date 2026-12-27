import { ipcMain } from 'electron'
import { isUseId, POE2_USE_BUILD_CHANNELS, type UseBuildDone } from '../../../shared/poe2/use-build'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { assertAppRenderer, withoutPlaces } from '../build/build-ipc-guards'
import type { Poe2BuildStore } from '../build/build-store'
import { UseBuildDesk, refusedUse, type GoesAlong } from './use-build-desk'
import { tellUsedFrom } from './used-ahead'

/** The window sends only the id of a card main gave: never a build, a name or a place. */
export function registerPoe2UseBuild(store: Poe2BuildStore, along: GoesAlong): UseBuildDesk {
  const changed = (): void => sendToTrustedUIRenderer(POE2_USE_BUILD_CHANNELS.changed, null)
  const made = new UseBuildDesk({ store, along, changed })
  tellUsedFrom(made)
  // Another build on the screens, by whatever way, changes what the cards say.
  store.subscribeKept(changed)
  const handle = <T>(channel: string, run: (id: string) => Promise<T>): void => {
    ipcMain.handle(channel, (event, raw: unknown) => {
      assertAppRenderer(event.sender)
      if (!isUseId(raw)) {
        throw new Error('Blocked by Path of Newbie: invalid card of a build')
      }
      return run(raw)
    })
  }
  const done = (work: Promise<UseBuildDone>): Promise<UseBuildDone> => work.catch(refusedUse)
  handle(POE2_USE_BUILD_CHANNELS.get, (id) => withoutPlaces(() => made.get(id)))
  handle(POE2_USE_BUILD_CHANNELS.use, (id) => done(made.use(id)))
  handle(POE2_USE_BUILD_CHANNELS.goBack, (id) => done(made.goBack(id)))
  handle(POE2_USE_BUILD_CHANNELS.moved, (id) => withoutPlaces(() => made.moved(id)))
  ipcMain.handle(POE2_USE_BUILD_CHANNELS.moves, (event) => {
    assertAppRenderer(event.sender)
    return withoutPlaces(() => made.moves())
  })
  return made
}
