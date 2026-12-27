import type { Poe2Build } from '../../../shared/poe2/build'
import { phasesOf } from '../../../shared/poe2/build/phases'
import {
  keepsEarlier,
  MOST_PATHS,
  ORIGINAL_PATH,
  pathChanges,
  SWAPS_PATH,
  type BuildPath,
  type OfferedPath,
  type PathDone,
  type PathNumbers,
  type PathsCompared
} from '../../../shared/poe2/paths'
import type { Poe2BuildStore } from '../build/build-store'
import { parsePob2Xml } from '../build/pob-parser'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { ApartOffers, pobCode } from './apart-offers'
import { isOwn, PathReader, type Opened } from './path-reader'
import { dropOldOffers } from './old-offers'
import { pathName, PRISTINE, readNote, saveNote, type PathNote } from './path-files'
import { sinceOf, type NewPath, type NewPathAnswer } from './new-path'
import { measureBoth, type PathMeter } from './path-meter'

export type PathDeskParts = {
  readonly store: Poe2BuildStore
  /** Null while there is no engine: only what each path was offered with is shown then. */
  readonly measure: PathMeter | null
  /** The paths of this build are not the ones it told. */
  readonly changed: (build: string) => void
}

/** Offers, uses, renames, takes out and compares the paths of a build. */
export class PathDesk {
  private readonly apart: ApartOffers
  private readonly reader: PathReader

  constructor(private readonly parts: PathDeskParts) {
    this.reader = new PathReader(parts.store)
    this.apart = new ApartOffers(parts.store)
  }

  originalInUse(): ReturnType<PathReader['originalInUse']> {
    return this.reader.originalInUse()
  }

  list(build: string): Promise<readonly BuildPath[]> {
    return this.reader.list(build)
  }

  /** What a conversation offered, wherever its build is now. */
  async get(id: string): Promise<OfferedPath | null> {
    if (this.apart.has(id)) {
      return this.apart.get(id)
    }
    const build = await this.reader.buildOf(id)
    if (build === null) {
      return null
    }
    return this.reader.inTurn(async () => {
      const [roots, opened] = [
        await this.parts.store.paths.roots(build),
        await this.reader.open(build, id)
      ]
      if (!roots || !opened?.note) {
        return null
      }
      const { note, saved } = opened
      return {
        path: {
          ...this.reader.said(roots.original.build, saved.build, note),
          id,
          current: this.reader.inUse(build) === id
        },
        apart: null,
        kept: note.kept,
        before: note.before,
        after: note.after,
        isHere: (await this.reader.current()) === build,
        isOld: note.over !== '' && note.over !== fingerprintXml(roots.original.xml ?? '')
      }
    })
  }

  /** Path of Building's code of an offered one, whole. */
  async code(id: string): Promise<string | null> {
    const build = this.apart.has(id) ? null : await this.reader.buildOf(id)
    const opened =
      build === null ? null : await this.reader.inTurn(() => this.reader.open(build, id))
    const xml = opened?.saved.xml ?? this.apart.xmlOf(id)
    return xml === null ? null : pobCode(xml)
  }

  /** Keeps what was worked out beside the build on the screens, and says how the answer names it. */
  async offer(path: NewPath): Promise<NewPathAnswer> {
    const { name, xml, over, since, before, after } = path
    const said = pathName(name)
    if (!said) {
      return { ok: false, reason: 'no-name' }
    }
    if (over === null) {
      try {
        const build = parsePob2Xml(xml, { kind: 'code', importedAt: new Date().toISOString() })
        const from = path.from ?? null
        return { ok: true, id: this.apart.add({ name: said, build, xml, from, before, after }) }
      } catch {
        return { ok: false, reason: 'unreadable' }
      }
    }
    const build = await this.reader.current()
    const answer = await this.reader.inTurn(async (): Promise<NewPathAnswer> => {
      const { paths } = this.parts.store
      const original = build === null ? null : (await paths.roots(build))?.original
      if (build === null || !original || original.xml === null || original.xml !== over.xml) {
        return { ok: false, reason: 'no-build' }
      }
      let made: Poe2Build
      try {
        // The same build going on: its points, its pieces and its conversation are of this path too.
        made = parsePob2Xml(xml, original.build.source)
      } catch {
        return { ok: false, reason: 'unreadable' }
      }
      if (made.character.className !== original.build.character.className) {
        return { ok: false, reason: 'other-class' }
      }
      const phase = phasesOf(original.build).find(({ key }) => key === since)
      if (pathChanges(original.build, made).list.length === 0) {
        return { ok: false, reason: 'no-change' }
      }
      if (since !== null && (!phase || !keepsEarlier(original.build, made, since))) {
        return { ok: false, reason: 'changes-earlier' }
      }
      try {
        const id = await paths.create(
          build,
          {
            build: made,
            xml,
            ...(original.isReadBefore && { isReadBefore: original.isReadBefore })
          },
          {
            name: said,
            kind: 'path',
            kept: false,
            at: new Date().toISOString(),
            since: phase ? sinceOf(phase) : null,
            over: fingerprintXml(original.xml),
            before,
            after
          }
        )
        await dropOldOffers(paths, build)
        return { ok: true, id }
      } catch (error) {
        console.error('[poe2] the offered path was not kept', error)
        return { ok: false, reason: 'not-saved' }
      }
    })
    return answer
  }

  /** The build goes on the screens by this path, which from then on is one of the person's. `full`: it
   *  would be one more than there is room for, and nothing changed. */
  async use(build: string, id: string): Promise<Poe2Build | 'full'> {
    const { store } = this.parts
    if (isOwn(id) && (await this.isFull(build, id))) {
      return 'full'
    }
    const place = await this.reader.inTurn(() => store.paths.placeOf(build, id))
    if (isOwn(id)) {
      await this.change(build, id, { kept: true })
    }
    const shown = await store.use(build, place)
    this.parts.changed(build)
    return shown
  }

  async keep(id: string): Promise<PathDone> {
    if (this.apart.has(id)) {
      return this.apart.keep(id)
    }
    const build = await this.reader.buildOf(id)
    if (build === null) {
      return { ok: false, reason: 'gone' }
    }
    if (await this.isFull(build, id)) {
      return { ok: false, reason: 'too-many' }
    }
    return this.told(build, () => this.change(build, id, { kept: true }))
  }

  /** Only of a build kept apart: a path is taken out in the list of its build. */
  undo(id: string): Promise<PathDone> {
    return this.apart.undo(id)
  }

  /** One more path has no room. One that is already the person's always goes on. */
  private async isFull(build: string, id: string): Promise<boolean> {
    const paths = await this.list(build)
    // The original does not count among the person's.
    return !paths.some((one) => one.id === id) && paths.length > MOST_PATHS
  }

  /** What nobody kept leaves the disk, in every build. */
  async forgetOffers(): Promise<boolean> {
    this.apart.forget()
    const { store } = this.parts
    try {
      for (const { id } of await store.listKept()) {
        await store.inTurn(() => dropOldOffers(store.paths, id, 0))
      }
      return true
    } catch (error) {
      console.error('[poe2] the offered paths were not erased', error)
      return false
    }
  }

  async rename(build: string, id: string, name: string): Promise<PathDone> {
    return id === ORIGINAL_PATH
      ? { ok: false, reason: 'gone' }
      : this.told(build, () => this.change(build, id, { name: pathName(name) }))
  }

  /** The one in use gives its place to the original, which is never taken out. */
  async remove(build: string, id: string): Promise<PathDone> {
    if (id === ORIGINAL_PATH || !(await this.reader.has(build, id))) {
      return { ok: false, reason: 'gone' }
    }
    const { store } = this.parts
    return this.told(build, async () => {
      const place = id === SWAPS_PATH ? '' : id
      if (this.reader.inUse(build) === place) {
        await this.leave(build)
      }
      await this.reader.inTurn(() => store.paths.drop(build, place))
      return true
    })
  }

  /** Both measured now, at the stage the person looks at; without an engine, what each was offered
   *  with. */
  async compare(build: string, before: string, after: string): Promise<PathsCompared> {
    const kept = (await this.parts.store.listKept()).find(({ id }) => id === build)
    const [one, other] = await this.reader.inTurn(async () => {
      const { paths } = this.parts.store
      const places = [await paths.placeOf(build, before), await paths.placeOf(build, after)]
      return [await this.reader.open(build, places[0]!), await this.reader.open(build, places[1]!)]
    })
    const both = await measureBoth(
      this.parts.measure,
      [one?.saved ?? null, other?.saved ?? null],
      kept?.stage ?? null
    )
    if (both) {
      return { before: both[0], after: both[1] }
    }
    const known = (id: string, mine: Opened | null, beside: Opened | null): PathNumbers | null =>
      id === ORIGINAL_PATH ? (beside?.note?.before ?? null) : (mine?.note?.after ?? null)
    return { before: known(before, one, other), after: known(after, other, one) }
  }

  private async change(build: string, id: string, change: Partial<PathNote>): Promise<boolean> {
    const { store } = this.parts
    if (!(await this.reader.has(build, id))) {
      return false
    }
    await this.reader.inTurn(async () => {
      const folder = store.paths.folder(build, id === SWAPS_PATH ? PRISTINE : id)
      await saveNote(folder, { ...(await readNote(folder)), ...change })
    })
    return true
  }

  private async told(build: string, work: () => Promise<boolean>): Promise<PathDone> {
    try {
      if (!(await work())) {
        return { ok: false, reason: 'gone' }
      }
    } catch (error) {
      console.error('[poe2] the path was not changed', error)
      return { ok: false, reason: 'not-saved' }
    }
    this.parts.changed(build)
    return { ok: true }
  }

  /** The build goes back to the original, on the screens or only in the list. */
  private async leave(build: string): Promise<void> {
    const { store } = this.parts
    const place = await this.reader.inTurn(() => store.paths.placeOf(build, ORIGINAL_PATH))
    await ((await this.reader.current()) === build
      ? store.use(build, place)
      : this.reader.inTurn(() => store.paths.choose(build, place)))
  }
}
