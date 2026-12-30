import path from 'node:path'
import {
  isPoe2BuildError,
  Poe2BuildError,
  type Poe2Build,
  type Poe2KeptBuild
} from '../../../shared/poe2/build'
import { COMPANION_BUILD_FILE } from '../../../shared/poe2/companion-choices'
import { BuildListeners } from './build-listeners'
import { BuildReader } from './build-reader'
import { removeOldText, writeBuild, type ReadBuild, type SavedBuild } from './build-files'
import { tellListNotKept, tellNotRemoved, type Poe2BuildStoreOptions } from './build-store-options'
import { removeCompanionSummary } from './companion-summary'
import { broughtAs, cardOf, keptBuilds, placeOf, type Bringing } from './kept-cards'
import { FIRST, removeBuildFiles } from './kept-list'
import { KeptEdits } from './kept-edits'
import { KeptMade } from './kept-made'
import { KeptShelf } from './kept-shelf'
import { WriteTurns } from './write-turns'
import { PathShelf } from '../paths/path-shelf'
import { whatIsThere } from './same-content'
import { originalOf, type OriginalStore } from './original-store'
import type { PartFile } from './part-files'

export { POE2_BUILD_OLD_XML_FILE, POE2_BUILD_STORAGE_FILE } from './kept-list'
export type { SavedBuild }
const COMPANION_FOLDER_NAME = 'floating-workspace'

/**
 * Keeps every build the person brought inside the app's own userData folder, one of them on the
 * screens, and notifies listeners whenever that one changes. Each has a folder of its own, where its
 * swaps, its plans and the file it follows are too: to change which one is on the screens is to write
 * one name.
 */
export class Poe2BuildStore {
  private readonly userDataDir: string
  private readonly companionSummaryPath: string
  private readonly now: () => string
  private readonly reader: BuildReader
  private readonly onKept?: (kept: readonly Poe2KeptBuild[]) => void
  private readonly listeners: BuildListeners
  private reading: Promise<SavedBuild | null> | null = null
  private readonly turns = new WriteTurns(() => this.shelf.readHeld())
  readonly shelf: KeptShelf
  readonly edits: KeptEdits
  readonly made: KeptMade
  /** Change anything of them only inside `inTurn`. */
  readonly paths: PathShelf
  /** The build as its own file has it, whichever path the screens follow. */
  readonly original: OriginalStore

  constructor(options: Poe2BuildStoreOptions) {
    this.userDataDir = options.userDataDir
    this.companionSummaryPath =
      options.companionSummaryPath ??
      path.join(options.userDataDir, COMPANION_FOLDER_NAME, COMPANION_BUILD_FILE)
    this.now = options.now ?? (() => new Date().toISOString())
    this.shelf = new KeptShelf(options.userDataDir, this.now)
    this.paths = new PathShelf(this.shelf, this.now)
    this.original = originalOf({
      store: this,
      shelf: this.shelf,
      hold: (id, saved) => this.hold(id, saved),
      tell: async (build) => {
        await this.tellKept()
        return build ? this.listeners.tellChanged(build) : undefined
      }
    })
    this.reader = new BuildReader({ ...options, now: this.now })
    this.listeners = new BuildListeners(options.onChanged)
    this.onKept = options.onKept
    const parts = {
      shelf: this.shelf,
      ready: () => this.getSaved(),
      inTurn: (task: () => Promise<void>) => this.turns.next(task),
      tell: () => this.tellKept(),
      tellShown: async () => this.listeners.tellChanged(await this.getCurrent())
    }
    this.edits = new KeptEdits(parts)
    this.made = new KeptMade({ ...parts, root: this.userDataDir, now: this.now, store: this })
  }

  subscribe(listener: (build: Poe2Build | null) => void): () => void {
    return this.listeners.subscribe(listener)
  }

  /** Told when anything in the list of builds changes. */
  subscribeKept(listener: () => void): void {
    this.listeners.subscribeKept(listener)
  }

  /** Told when the person puts another of the kept builds on the screens, or brings one by any way. */
  subscribeUsed(listener: (id: string, isBrought: boolean) => void): void {
    this.listeners.subscribeUsed(listener)
  }

  getUserDataDir(): string {
    return this.userDataDir
  }

  /** Where the build on the screens has what is only its own. */
  async folder(): Promise<string> {
    await this.getSaved()
    return this.shelf.folderInUse(this.shelf.list.current)
  }

  /** Where the build on the screens has what is of the person and no path changes, such as their money. */
  async ownFolder(): Promise<string> {
    await this.getSaved()
    return this.shelf.folderOf(this.shelf.list.current)
  }

  /** Of every build and every path of it, the one on the screens first. */
  async folders(): Promise<readonly string[]> {
    const current = await this.folder()
    return [current, ...(await this.paths.allFolders()).filter((folder) => folder !== current)]
  }

  readonly heraldPace = (): ReturnType<KeptShelf['pace']> => this.shelf.pace()

  async getCurrentXml(): Promise<string | null> {
    return (await this.getSaved())?.xml ?? null
  }

  async getCurrent(): Promise<Poe2Build | null> {
    return (await this.getSaved())?.build ?? null
  }

  /** Both at once: asked for one by one, another build may arrive in between. */
  getSaved(): Promise<SavedBuild | null> {
    // Shared, so a second reader waits for the file instead of being told there is no build.
    if (!this.reading) {
      const read = this.readSaved(() => this.reading === read)
      this.reading = read
    }
    return this.reading
  }

  /** The one on the screens first, then the ones used last. */
  async listKept(): Promise<readonly Poe2KeptBuild[]> {
    const saved = await this.getSaved()
    return keptBuilds(await this.shelf.known(), saved && this.shelf.list.current)
  }

  /** Of any kept build, without putting it on the screens. */
  async openKept(id: string): Promise<SavedBuild | null> {
    const saved = await this.getSaved()
    if (id === this.shelf.list.current) {
      return saved
    }
    return this.shelf.cards.has(id) ? this.shelf.read(id) : null
  }

  /** Beside the others, or as the one with the very same content. Never in the place of another. */
  async save(came: ReadBuild, by: Bringing = {}): Promise<Poe2Build> {
    let { build } = came
    let used = ''
    try {
      await this.shelf.open()
      await this.turns.next(async () => {
        const there = await whatIsThere(came, this, by)
        const place = placeOf(came.build, there, by)
        const { id } = place
        const fresh = { ...came, build: place.build }
        const next = there.same?.stays ?? fresh
        build = next.build
        used = id
        if (place.isNew) {
          await writeBuild(this.shelf.folderOf(id), fresh)
        } else if (next === fresh) {
          await this.paths.writeOriginal(id, fresh, { keepsSwaps: true })
        }
        const list = broughtAs(this.shelf.using(id, { ...place.entry, path: '' }), id, by)
        try {
          await by.prepare?.(id, build, this.shelf.folderOf(id))
          await this.shelf.keep(list)
        } catch (error) {
          if (place.isNew) {
            await removeBuildFiles(this.userDataDir, id).catch(() => undefined)
          }
          throw error
        }
        this.hold(id, next)
      })
    } catch (error) {
      throw isPoe2BuildError(error)
        ? error
        : new Poe2BuildError('not-saved', 'the build could not be written', { cause: error })
    }
    await this.tellKept()
    this.listeners.tellChanged(build)
    this.listeners.tellUsed(used, true)
    return build
  }

  /** Writes only over the build on the screens, while its text is `expectedXml`, and says whether it
   *  did. `prepare` runs just before, in the same turn: only a swap has one, and only the taking back
   *  of a swap has none. */
  async saveOver(
    expectedXml: string,
    build: Poe2Build,
    xml: string,
    prepare?: () => Promise<void>
  ): Promise<boolean> {
    let written = false
    try {
      // Outside the turn: reading a damaged file waits for one of its own.
      const isOver = async (): Promise<boolean> => (await this.getCurrentXml()) === expectedXml
      if (!(await isOver())) {
        return false
      }
      await this.turns.next(async () => {
        if (!(await isOver())) {
          return
        }
        const over = await this.getSaved()
        // The files it was made of, and how they were read, are still the same.
        const saved = { ...over, build, xml }
        await this.paths.write(this.shelf.list.current, over, saved, prepare)
        this.hold(this.shelf.list.current, saved)
        written = true
      })
    } catch (error) {
      throw new Poe2BuildError('not-saved', 'the build could not be written', { cause: error })
    }
    if (written) {
      await this.tellKept()
      this.listeners.tellChanged(build)
    }
    return written
  }

  /** Puts one of the kept builds on the screens; with `place`, by that path of it from now on, and with
   *  `character` as the build of that one. */
  async use(id: string, place?: string, character?: string): Promise<Poe2Build> {
    await this.getSaved()
    const before = this.shelf.list.current
    let used: SavedBuild | null = null
    await this.turns.next(async () => {
      used = this.shelf.cards.has(id) ? await this.shelf.read(id, place) : null
      if (!used) {
        throw new Poe2BuildError('bad-file', 'the kept build did not open')
      }
      const list = this.shelf.using(id, place === undefined ? {} : { path: place })
      await this.shelf.keep(broughtAs(list, id, { character })).catch((cause: unknown) => {
        throw new Poe2BuildError('not-saved', 'the choice of build was not kept', { cause })
      })
      this.hold(id, used)
    })
    const { build } = used as unknown as SavedBuild
    await this.tellKept()
    this.listeners.tellChanged(build)
    if (id !== before || place === undefined) {
      this.listeners.tellUsed(id, false)
    }
    return build
  }

  /** Takes one out of the list, with what is only its own. Without the one on the screens, the one
   *  used before it takes its place. */
  async remove(id: string): Promise<void> {
    const saved = await this.getSaved()
    const isCurrent = id === this.shelf.list.current
    if (!this.shelf.cards.has(id) && !(isCurrent && saved === null)) {
      return
    }
    let next = saved
    await this.turns.next(async () => {
      await this.shelf.takeOut(id)
      if (id === this.shelf.list.current) {
        next = await this.shelf.firstThatOpens()
        if (!next) {
          this.shelf.list = { ...this.shelf.list, current: FIRST }
          await removeCompanionSummary(this.userDataDir, this.companionSummaryPath)
        }
        this.reading = Promise.resolve(next)
      }
      // The files are gone: a list that still names one says nothing.
      await this.shelf.keep(this.shelf.list).catch(tellListNotKept)
    })
    await this.tellKept()
    if (isCurrent) {
      this.listeners.tellChanged(next?.build ?? null)
    }
  }

  /** The build on the screens leaves the list. */
  async clear(): Promise<void> {
    await this.getSaved()
    await this.remove(this.shelf.list.current)
  }

  async importCode(rawCode: string): Promise<Poe2Build> {
    return this.save(await this.reader.code(rawCode))
  }

  async importLink(rawUrl: string): Promise<Poe2Build> {
    return this.save(await this.reader.link(rawUrl))
  }

  async importFile(filePath: string): Promise<Poe2Build> {
    return this.save(await this.reader.file(filePath))
  }

  /** `site` and `guide`: the site and the page whose own button gave the file. */
  async importText(
    text: string,
    fileName: string,
    { guide, ...by }: Pick<Bringing, 'site' | 'into'> & { readonly guide?: string } = {}
  ): Promise<Poe2Build> {
    return this.save(await this.reader.text(text, fileName, guide), by)
  }

  /** Several files of a guide as one build: in the place of a kept one, or beside the others. Those in
   *  `drop` are inside it, and leave only after it is on the disk. */
  async join(
    files: readonly PartFile[],
    { into, drop, site }: { into: string | null; drop: readonly string[]; site: string }
  ): Promise<Poe2Build> {
    const build = await this.save(await this.reader.parts(files), { into, drop, site })
    for (const id of drop.filter((one) => one !== into)) {
      await this.remove(id).catch(tellNotRemoved)
    }
    return build
  }

  /** In a turn: what every reader gets of the build on the screens. */
  private hold(id: string, saved: SavedBuild): void {
    this.shelf.cards.set(id, cardOf(saved.build))
    this.reading = Promise.resolve(saved)
  }

  private async tellKept(): Promise<void> {
    if (this.onKept) {
      this.onKept(await this.listKept())
    }
    this.listeners.tellKept()
  }

  private async readSaved(isCurrent: () => boolean): Promise<SavedBuild | null> {
    await this.shelf.open()
    const saved = await this.shelf.firstThatOpens(isCurrent)
    if (saved || !isCurrent()) {
      return saved
    }
    await this.turns.next(async () => {
      if (!isCurrent()) {
        return
      }
      await removeOldText(this.userDataDir)
      await removeCompanionSummary(this.userDataDir, this.companionSummaryPath)
    })
    if (isCurrent()) {
      this.listeners.tellChanged(null)
    }
    return null
  }

  /** For what changes the paths: one at a time, with every other change of the builds. */
  async inTurn<T>(task: () => Promise<T>): Promise<T> {
    await this.getSaved()
    return this.turns.next(task)
  }
}
