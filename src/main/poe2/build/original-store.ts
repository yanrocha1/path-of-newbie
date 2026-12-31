import { Poe2BuildError, type Poe2Build } from '../../../shared/poe2/build'
import { readBuildIn, type ReadBuild, type SavedBuild } from './build-files'
import type { Poe2BuildStore } from './build-store'
import type { KeptShelf } from './kept-shelf'

/** What follows the person's Path of Building file asks: it is about the build that file made, also
 *  while the screens are on a path of the person's own. */
export type OriginalStore = Pick<
  Poe2BuildStore,
  'folder' | 'getCurrent' | 'getCurrentXml' | 'getUserDataDir' | 'saveOver' | 'subscribe'
> & {
  /** Of every kept build. */
  readonly folders: () => Promise<readonly string[]>
  /** Another build of the same file: beside this one, and on the screens. */
  readonly bringBeside: (xml: string, fileName: string) => Promise<Poe2Build>
  /** Of the kept build with this folder, whichever path it is on. */
  readonly originalIn: (folder: string) => Promise<Poe2Build | null>
  /** Puts it on the screens. */
  readonly useIn: (folder: string) => Promise<Poe2Build>
}

type Parts = {
  readonly store: Poe2BuildStore
  readonly shelf: KeptShelf
  /** In the turn: this is what the screens read from now on. */
  readonly hold: (id: string, saved: ReadBuild) => void
  /** After it: `build` is null when what is on the screens is the same. */
  readonly tell: (build: Poe2Build | null) => Promise<void>
}

export function originalOf({ store, shelf, hold, tell }: Parts): OriginalStore {
  const own = async (): Promise<SavedBuild | null> => {
    const saved = await store.getSaved()
    const { current } = shelf.list
    return saved && shelf.inUse(current) !== '' ? readBuildIn(shelf.folderOf(current)) : saved
  }

  const idOf = (folder: string): string =>
    [...shelf.cards.keys()].find((id) => shelf.folderOf(id) === folder) ?? ''

  /** The guide's own file has another text: the original is that one from now on. Whoever is on a path
   *  of their own stays there. */
  async function saveOver(over: string, build: Poe2Build, xml: string): Promise<boolean> {
    let isShown = false
    let written = false
    try {
      written = await store.inTurn(async () => {
        const { current } = shelf.list
        if ((await readBuildIn(shelf.folderOf(current)))?.xml !== over) {
          return false
        }
        // On the swaps, the person was asked and gave them up; on another path they only heard of the file.
        const keepsSwaps = shelf.inUse(current) !== ''
        await store.paths.writeOriginal(current, { build, xml }, { keepsSwaps })
        isShown = shelf.inUse(current) === ''
        if (isShown) {
          hold(current, { build, xml })
        }
        return true
      })
    } catch (error) {
      throw new Poe2BuildError('not-saved', 'the build could not be written', { cause: error })
    }
    if (written) {
      await tell(isShown ? build : null)
    }
    return written
  }

  return {
    folder: async () => {
      await store.getSaved()
      return shelf.folderOf(shelf.list.current)
    },
    folders: async () => {
      await store.getSaved()
      return [...shelf.cards.keys()].map((id) => shelf.folderOf(id))
    },
    getCurrent: async () => (await own())?.build ?? null,
    getCurrentXml: async () => (await own())?.xml ?? null,
    getUserDataDir: () => store.getUserDataDir(),
    saveOver,
    bringBeside: (xml, fileName) => store.importText(xml, fileName),
    originalIn: (folder) =>
      store.inTurn(async () => (await store.paths.roots(idOf(folder)))?.original.build ?? null),
    useIn: (folder) => store.use(idOf(folder)),
    subscribe: (listener) => store.subscribe(listener)
  }
}
