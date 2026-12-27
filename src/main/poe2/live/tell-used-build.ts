import type { Poe2BuildStore } from '../build/build-store'
import type { LiveDesk } from './live-desk-type'

/** A build the person brings, or puts on the screens, says who they play. */
export function tellUsedBuild(
  store: Pick<Poe2BuildStore, 'subscribeUsed' | 'listKept'>,
  desk: Pick<LiveDesk, 'state' | 'playing' | 'useLog'>
): { readonly useLog: LiveDesk['useLog'] } {
  store.subscribeUsed((id, isBrought) => {
    store
      .listKept()
      .then((kept) => desk.playing(id, kept, isBrought ? 'brought' : 'used'))
      .catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] the build put on the screens was not followed', error.code)
      )
  })
  return {
    /** A build that came before there was any log says it too. */
    async useLog(log) {
      const isFirst = desk.state().characters.length === 0
      await desk.useLog(log)
      const kept = isFirst ? await store.listKept() : []
      const brought = kept.find(({ current }) => current)
      if (brought) {
        await desk.playing(brought.id, kept, 'brought')
      }
    }
  }
}
