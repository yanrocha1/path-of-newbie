import type { ReadBuild } from './build-files'
import { writeBuild } from './build-files'
import type { Poe2BuildStore } from './build-store'
import { besideOthers, cardOf } from './kept-cards'
import { removeBuildFiles, withEntry } from './kept-list'
import type { KeptShelf } from './kept-shelf'

/** Keeps the builds made in the app, which nobody brought. */
export class KeptMade {
  constructor(
    private readonly deps: {
      readonly shelf: KeptShelf
      readonly root: string
      readonly now: () => string
      readonly ready: () => Promise<unknown>
      /** One write at a time, with those of the builds. */
      readonly inTurn: (task: () => Promise<void>) => Promise<void>
      readonly tell: () => Promise<void>
      readonly store: Pick<Poe2BuildStore, 'use'>
    }
  ) {}

  /** Beside the others, and says its id. The one in use stays in use; only with none in use this one
   *  goes to the screens. */
  async keepBeside({ build, xml }: ReadBuild, label: string): Promise<string> {
    const { shelf, root, now, ready, inTurn, tell, store } = this.deps
    const saved = await ready()
    let kept = ''
    await inTurn(async () => {
      const there = { known: await shelf.known(), list: shelf.list, ids: [...shelf.cards.keys()] }
      const place = besideOthers(build, there, label, now())
      await writeBuild(shelf.folderOf(place.id), { build: place.build, xml })
      try {
        await shelf.keep(withEntry(shelf.list, place.id, place.entry))
      } catch (error) {
        await removeBuildFiles(root, place.id).catch(() => undefined)
        throw error
      }
      shelf.cards.set(place.id, cardOf(place.build))
      kept = place.id
    })
    await (saved ? tell() : store.use(kept))
    return kept
  }
}
