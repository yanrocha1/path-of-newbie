import { folderOfPath } from '../paths/path-files'
import { readBuildIn, type SavedBuild } from './build-files'
import { cardOf, type Card, type KnownCard } from './kept-cards'
import {
  buildsOnDisk,
  folderOfBuild,
  NEW_ENTRY,
  readList,
  removeBuildFiles,
  saveList,
  usingBuild,
  withEntry,
  type KeptEntry,
  type KeptList
} from './kept-list'

export type BuildPlace = {
  readonly saved: SavedBuild
  readonly id: string
  readonly path: string
  /** Of the path in use, and of the build itself. */
  readonly folder: string
  readonly ownFolder: string
}

/** The kept builds on the disk, and the list of them. Who changes it does so one at a time. */
export class KeptShelf {
  private opening: Promise<void> | null = null
  /** While it is, `list` is made up, and must not go over the one on the disk. */
  private isListHeld = false
  list: KeptList = { current: '', builds: {} }
  /** The builds there are; null for one not read yet, or that did not open. */
  readonly cards = new Map<string, Card | null>()

  constructor(
    private readonly root: string,
    private readonly now: () => string
  ) {}

  /** How the person plays the build on the screens. */
  pace(): KeptEntry['herald'] | null {
    return this.list.builds[this.list.current]?.herald ?? null
  }

  folderOf(id: string): string {
    return folderOfBuild(this.root, id)
  }

  /** The folder of the path a build goes by; empty for its own. */
  inUse(id: string): string {
    return this.list.builds[id]?.path ?? ''
  }

  /** Where the build has what is of the path in use. */
  folderInUse(id: string): string {
    return folderOfPath(this.folderOf(id), this.inUse(id))
  }

  /** Of the build on the screens, which is `saved`. */
  placeOf(saved: SavedBuild): BuildPlace {
    const id = this.list.current
    return {
      saved,
      id,
      path: this.inUse(id),
      folder: this.folderInUse(id),
      ownFolder: this.folderOf(id)
    }
  }

  /** Counts only once it is on the disk. */
  async keep(list: KeptList): Promise<void> {
    if (this.isListHeld) {
      throw new Error('the list of builds is held')
    }
    await saveList(this.root, list)
    this.list = list
  }

  open(): Promise<void> {
    this.opening ??= buildsOnDisk(this.root).then(({ list, ids, isListHeld }) => {
      this.list = list
      this.isListHeld = isListHeld
      ids.forEach((id) => this.cards.set(id, null))
    })
    return this.opening
  }

  /** Before any change: the list that was held when the app opened, once it is free. */
  async readHeld(): Promise<void> {
    const kept = this.isListHeld ? await readList(this.root) : null
    if (!kept) {
      return
    }
    const { current } = this.list
    const path = this.inUse(current)
    for (const id of this.cards.keys()) {
      if (id !== current && kept.builds[id]?.path) {
        this.cards.set(id, null)
      }
    }
    // The build on the screens stays, by the path it was read from.
    const list = { current, builds: { ...this.list.builds, ...kept.builds } }
    this.list = withEntry(list, current, { path })
    this.isListHeld = false
  }

  /** Those that open, newest first. */
  async known(): Promise<readonly KnownCard[]> {
    await this.open()
    for (const [id, card] of this.cards) {
      if (!card) {
        await this.read(id)
      }
    }
    return [...this.cards]
      .flatMap(([id, card]) =>
        card ? [{ ...card, id, entry: this.list.builds[id] ?? NEW_ENTRY }] : []
      )
      .toSorted((one, other) => other.entry.usedAt - one.entry.usedAt)
  }

  using(id: string, entry?: Partial<KnownCard['entry']>): KeptList {
    const { current } = this.list
    const left = this.cards.has(current) ? current : null
    return usingBuild(this.list, { id, left, now: this.now() }, entry)
  }

  /** `place`: of a path that is not the one in use; it says nothing of the build in the list. */
  async read(id: string, place?: string): Promise<SavedBuild | null> {
    if (place !== undefined) {
      return readBuildIn(folderOfPath(this.folderOf(id), place))
    }
    const before = this.cards.get(id)
    const saved = await this.readInUse(id)
    // Taken out of the list, or saved again, while it was being read: what was read is no longer it.
    if (this.cards.has(id) && this.cards.get(id) === before) {
      this.cards.set(id, saved && cardOf(saved.build))
    }
    return saved
  }

  async takeOut(id: string): Promise<void> {
    await removeBuildFiles(this.root, id)
    this.cards.delete(id)
    const { [id]: _gone, ...builds } = this.list.builds
    this.list = { ...this.list, builds }
  }

  /** A path that does not open leaves the build itself, which stands in its place from then on. */
  private async readInUse(id: string): Promise<SavedBuild | null> {
    const place = this.inUse(id)
    const saved = await readBuildIn(this.folderInUse(id))
    if (saved || place === '') {
      return saved
    }
    const own = await readBuildIn(this.folderOf(id))
    if (own && this.inUse(id) === place) {
      this.list = withEntry(this.list, id, { path: '' })
    }
    return own
  }

  /** The one the list names or, when that does not open, the one used last that does. */
  async firstThatOpens(isStill = (): boolean => true): Promise<SavedBuild | null> {
    const usedAt = (id: string): number => this.list.builds[id]?.usedAt ?? 0
    const { current } = this.list
    const others = [...this.cards.keys()].filter((id) => id !== current)
    const ids = others.toSorted((one, other) => usedAt(other) - usedAt(one))
    for (const id of this.cards.has(current) ? [current, ...ids] : ids) {
      const saved = await this.read(id)
      if (saved) {
        if (isStill()) {
          this.list = { ...this.list, current: id }
        }
        return saved
      }
    }
    return null
  }
}
