import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { ORIGINAL_PATH, SWAPS_PATH } from '../../../shared/poe2/paths'
import { readBuildIn, writeBuild, type ReadBuild, type SavedBuild } from '../build/build-files'
import { POE2_BUILD_STORAGE_FILE, withEntry } from '../build/kept-list'
import type { KeptShelf } from '../build/kept-shelf'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { POE2_PLANS_FILE } from '../plan/plan-shelf'
import { POE2_SWAPS_FILE, SwapHistory } from '../swap/swap-history'
import {
  copyFiles,
  folderOfPath,
  placesIn,
  PRISTINE,
  readNote,
  removePath,
  saveNote,
  type PathNote
} from './path-files'

const hasText = (saved: SavedBuild | null): saved is ReadBuild => saved?.xml != null

/** Every path of a build came at the moment the build did. A version without paths takes a build out and
 *  leaves them there, and the next one it brings may be in that same place. */
export const isOfAnother = (path: SavedBuild, own: SavedBuild | null): boolean =>
  own !== null && path.build.source.importedAt !== own.build.source.importedAt

/** `swaps`: the build with what was accepted over the original; null while there is nothing. */
export type Roots = { readonly original: SavedBuild; readonly swaps: SavedBuild | null }

/**
 * The paths of the kept builds on the disk. A build's own files are the original until the first swap,
 * which first puts the original apart, where nothing writes again: what the swaps make goes on in the
 * place builds always had, and an older version of the app still opens it. Who changes anything here
 * does so in the store's turn.
 */
export class PathShelf {
  constructor(
    private readonly shelf: KeptShelf,
    private readonly now: () => string
  ) {}

  /** The original of a kept build and its swaps. The ones accepted before there were paths too: the
   *  history of swaps still has the build before the first of them. */
  async roots(id: string): Promise<Roots | null> {
    const folder = this.shelf.folderOf(id)
    const [own, pristine] = [
      await readBuildIn(folder),
      await readBuildIn(folderOfPath(folder, PRISTINE))
    ]
    if (hasText(pristine) && !isOfAnother(pristine, own)) {
      return { original: pristine, swaps: own && own.xml !== pristine.xml ? own : null }
    }
    if (!own) {
      return null
    }
    const behind = own.xml === null ? [] : await new SwapHistory(folder).behind(own.xml)
    const first = behind.findLast(({ earlier }) => earlier !== null)?.earlier
    if (!first) {
      return { original: own, swaps: null }
    }
    // The history has no phases: a swap never changes the files they came in.
    const original = { ...own, ...first }
    await this.keepPristine(folder, original)
    return { original, swaps: own }
  }

  /** Where a path is, by the name the window knows it by. */
  async placeOf(id: string, name: string): Promise<string> {
    if (name !== ORIGINAL_PATH) {
      return name === SWAPS_PATH ? '' : name
    }
    const roots = await this.roots(id)
    return roots?.swaps ? PRISTINE : ''
  }

  inUse(id: string): string {
    return this.shelf.inUse(id)
  }

  /** Of a build that is not on the screens. */
  choose(id: string, place: string): Promise<void> {
    return this.shelf.keep(withEntry(this.shelf.list, id, { path: place }))
  }

  read(id: string, place: string): Promise<SavedBuild | null> {
    return readBuildIn(this.folder(id, place))
  }

  folder(id: string, place: string): string {
    return folderOfPath(this.shelf.folderOf(id), place)
  }

  /** Those with a name of their own, offered ones too. */
  async others(id: string): Promise<readonly string[]> {
    return (await placesIn(this.shelf.folderOf(id))).filter((place) => place !== PRISTINE)
  }

  /** Whether the person has a path of their own in it, the swaps left out. */
  async hasKept(id: string): Promise<boolean> {
    const notes = (await this.others(id)).map((place) => readNote(this.folder(id, place)))
    return (await Promise.all(notes)).some(({ kept }) => kept)
  }

  /** Every folder of a build but its own. */
  async foldersOf(id: string): Promise<readonly string[]> {
    const folder = this.shelf.folderOf(id)
    return (await placesIn(folder)).map((place) => folderOfPath(folder, place))
  }

  /** Of every kept build, with its paths. */
  async allFolders(): Promise<readonly string[]> {
    const ids = [...this.shelf.cards.keys()]
    const all = ids.map(async (id) => [this.shelf.folderOf(id), ...(await this.foldersOf(id))])
    return (await Promise.all(all)).flat()
  }

  private note(kind: PathNote['kind'], over: ReadBuild | null, at = this.now()): PathNote {
    return {
      name: '',
      kind,
      kept: true,
      at,
      since: null,
      over: over ? fingerprintXml(over.xml) : '',
      before: null,
      after: null
    }
  }

  private async keepPristine(folder: string, original: ReadBuild): Promise<void> {
    const apart = folderOfPath(folder, PRISTINE)
    // The note is of the swaps, whose own place has no room for one.
    await saveNote(apart, this.note('swaps', original))
    await writeBuild(apart, original)
  }

  async create(id: string, made: ReadBuild, note: PathNote): Promise<string> {
    const place = randomUUID()
    const folder = this.folder(id, place)
    try {
      await saveNote(folder, note)
      await writeBuild(folder, made)
    } catch (error) {
      await removePath(this.shelf.folderOf(id), place).catch(() => undefined)
      throw error
    }
    return place
  }

  /** Over the path in use: a swap says how to `prepare` its way back, and taking one back does not. */
  write(
    id: string,
    over: SavedBuild | null,
    next: ReadBuild,
    prepare?: () => Promise<void>
  ): Promise<void> {
    return prepare && hasText(over)
      ? this.writeSwap(id, over, next, prepare)
      : this.writeUndone(id, next)
  }

  /** An accepted swap over the path in use. The original stays as it was, wherever it is. */
  private async writeSwap(
    id: string,
    over: ReadBuild,
    next: ReadBuild,
    prepare: () => Promise<void>
  ): Promise<void> {
    const own = this.shelf.folderOf(id)
    const place = this.shelf.inUse(id)
    if (place === PRISTINE) {
      await this.fork(id, over, next, prepare)
      return
    }
    const isFirst = place === '' && (await this.roots(id))?.swaps === null
    if (isFirst) {
      await this.keepPristine(own, over)
    }
    try {
      await prepare()
      await writeBuild(this.folder(id, place), next)
    } catch (error) {
      if (isFirst) {
        await removePath(own, PRISTINE).catch(() => undefined)
      }
      throw error
    }
    await this.forgetNumbers(id, place)
  }

  /** Swapping on the original itself begins another path, for what was accepted before stays too. */
  private async fork(
    id: string,
    over: ReadBuild,
    next: ReadBuild,
    prepare: () => Promise<void>
  ): Promise<void> {
    const { list } = this.shelf
    const place = await this.create(id, over, this.note('swaps', over))
    // The swap's way back is kept in the folder in use.
    this.shelf.list = withEntry(list, id, { path: place })
    try {
      await prepare()
      await writeBuild(this.folder(id, place), next)
      await this.shelf.keep(this.shelf.list)
    } catch (error) {
      this.shelf.list = list
      await removePath(this.shelf.folderOf(id), place).catch(() => undefined)
      throw error
    }
  }

  private async writeUndone(id: string, earlier: ReadBuild): Promise<void> {
    const place = this.shelf.inUse(id)
    await writeBuild(this.folder(id, place), earlier)
    const own = this.shelf.folderOf(id)
    if (place !== '') {
      await this.forgetNumbers(id, place)
    } else if ((await readBuildIn(folderOfPath(own, PRISTINE)))?.xml === earlier.xml) {
      // Everything was taken back: the build's own place is the original again.
      await removePath(own, PRISTINE).catch(() => undefined)
    }
  }

  /** What it was measured as is no longer what it is. */
  private async forgetNumbers(id: string, place: string): Promise<void> {
    const folder = this.folder(id, place)
    if (place === '' || place === PRISTINE) {
      return
    }
    const note = await readNote(folder)
    if (note.after) {
      await saveNote(folder, { ...note, before: null, after: null }).catch((error: unknown) => {
        console.error('[poe2] the old numbers of a path were not forgotten', error)
      })
    }
  }

  /** The guide's own new version. `keepsSwaps`: what the person had accepted goes on as a path. */
  async writeOriginal(
    id: string,
    next: ReadBuild,
    { keepsSwaps }: { readonly keepsSwaps: boolean }
  ): Promise<void> {
    const own = this.shelf.folderOf(id)
    const roots = keepsSwaps ? await this.roots(id) : null
    const left = roots?.swaps && roots.swaps.xml !== next.xml ? roots.original : null
    const place = left && randomUUID()
    try {
      if (left && place) {
        const { name, at } = await readNote(folderOfPath(own, PRISTINE))
        const folder = this.folder(id, place)
        const note = this.note('swaps', hasText(left) ? left : null, at)
        await saveNote(folder, { ...note, name })
        await copyFiles(own, folder, [POE2_SWAPS_FILE, POE2_PLANS_FILE, POE2_BUILD_STORAGE_FILE])
      }
      if (this.shelf.inUse(id) === PRISTINE) {
        await this.shelf.keep(withEntry(this.shelf.list, id, { path: '' }))
      }
      // Before the new text: a stop here still finds the old original behind the swaps.
      await removePath(own, PRISTINE)
      await writeBuild(own, next)
    } catch (error) {
      // The swaps are still where they were: each try would leave one more path like them.
      await (place && removePath(own, place).catch(() => undefined))
      throw error
    }
  }

  /** Takes a path out for good. It is never the one in use, nor the original. */
  async drop(id: string, place: string): Promise<void> {
    const own = this.shelf.folderOf(id)
    if (place !== '') {
      await removePath(own, place)
      return
    }
    const roots = await this.roots(id)
    if (!roots?.swaps || !hasText(roots.original)) {
      return
    }
    await writeBuild(own, roots.original)
    if (this.shelf.inUse(id) === PRISTINE) {
      await this.shelf.keep(withEntry(this.shelf.list, id, { path: '' }))
    }
    await rm(path.join(own, POE2_SWAPS_FILE), { force: true })
    await removePath(own, PRISTINE)
  }
}
