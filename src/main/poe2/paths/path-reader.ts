import type { Poe2Build } from '../../../shared/poe2/build'
import {
  isPathId,
  ORIGINAL_PATH,
  pathChanges,
  SWAPS_PATH,
  type BuildPath
} from '../../../shared/poe2/paths'
import { buildName } from '../../../shared/poe2/build/build-name'
import type { ReadBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'
import { PRISTINE, readNote, type PathNote } from './path-files'
import { isOfAnother } from './path-shelf'

export type Opened = { readonly saved: ReadBuild; readonly note: PathNote | null }

export const isOwn = (id: string): boolean =>
  isPathId(id) && id !== ORIGINAL_PATH && id !== SWAPS_PATH

/** Finds and tells the paths on the disk, and changes none. */
export class PathReader {
  constructor(private readonly store: Poe2BuildStore) {}

  /** The build on the screens as its guide made it; null with none, or without its text. */
  async originalInUse(): Promise<(ReadBuild & { readonly name: string }) | null> {
    const { store } = this
    const kept = (await store.listKept()).find(({ current }) => current)
    const original = kept && (await this.inTurn(() => store.paths.roots(kept.id)))?.original
    return kept && original && original.xml !== null
      ? {
          build: original.build,
          xml: original.xml,
          name: kept.label || kept.name || buildName(original.build)
        }
      : null
  }

  /** The original first, then the person's, the newest first. An offer is not one of them yet. */
  async list(build: string): Promise<readonly BuildPath[]> {
    return this.inTurn(async () => {
      const { paths } = this.store
      const roots = await paths.roots(build)
      if (!roots) {
        return []
      }
      const inUse = this.inUse(build)
      const { original, swaps } = roots
      const mine = swaps
        ? [
            {
              ...this.said(
                original.build,
                swaps.build,
                await readNote(paths.folder(build, PRISTINE))
              ),
              id: SWAPS_PATH,
              current: inUse === ''
            }
          ]
        : []
      for (const place of await paths.others(build)) {
        const opened = await this.open(build, place)
        if (opened?.note?.kept && !isOfAnother(opened.saved, original)) {
          const said = this.said(original.build, opened.saved.build, opened.note)
          mine.push({ ...said, id: place, current: inUse === place })
        }
      }
      return [
        {
          id: ORIGINAL_PATH,
          kind: 'original' as const,
          name: '',
          at: null,
          since: null,
          changes: { list: [], moreStages: 0 },
          current: !mine.some(({ current }) => current)
        },
        ...mine.toSorted((one, other) => (other.at ?? '').localeCompare(one.at ?? ''))
      ]
    })
  }

  said(
    original: Poe2Build,
    path: Poe2Build,
    { kind, name, at, since }: PathNote
  ): Omit<BuildPath, 'id' | 'current'> {
    return { kind, name, at, since, changes: pathChanges(original, path, since?.key) }
  }

  async open(build: string, place: string): Promise<Opened | null> {
    const { store } = this
    const saved = await store.paths.read(build, place)
    return saved && saved.xml !== null
      ? {
          saved: { build: saved.build, xml: saved.xml },
          note:
            place === '' || place === PRISTINE
              ? null
              : await readNote(store.paths.folder(build, place))
        }
      : null
  }

  has(build: string, id: string): Promise<boolean> {
    const { paths } = this.store
    return this.inTurn(async () =>
      id === SWAPS_PATH
        ? (await paths.roots(build))?.swaps != null
        : isOwn(id) && (await paths.others(build)).includes(id)
    )
  }

  inUse(build: string): string {
    return this.store.paths.inUse(build)
  }

  async current(): Promise<string | null> {
    return (await this.store.listKept()).find(({ current }) => current)?.id ?? null
  }

  async buildOf(id: string): Promise<string | null> {
    if (!isOwn(id)) {
      return null
    }
    for (const build of await this.store.listKept()) {
      if (await this.has(build.id, id)) {
        return build.id
      }
    }
    return null
  }

  inTurn<T>(task: () => Promise<T>): Promise<T> {
    return this.store.inTurn(task)
  }
}
