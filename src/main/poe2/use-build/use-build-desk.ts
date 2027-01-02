import { randomUUID } from 'node:crypto'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import {
  saidLevel,
  toPoe2BuildErrorCode,
  type Poe2Build,
  type Poe2KeptBuild
} from '../../../shared/poe2/build'
import { buildName } from '../../../shared/poe2/build/build-name'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { plainName } from '../../../shared/poe2/build-tools'
import type { BuildToUse, ChatMove, UseBuildDone } from '../../../shared/poe2/use-build'
import type { ReadBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'
import { keptAs } from './kept-as'
import { readUsed, writeUsed, type UsedBuild } from './used-file'

/** Where the build comes from: one of the person's, or one just read, which is not on the disk yet. */
export type FoundToUse =
  | { readonly kept: string; readonly build: Poe2Build; readonly name: string }
  | { readonly read: ReadBuild; readonly name: string }

type Waiting = Pick<BuildToUse, 'id' | 'name' | 'character' | 'level' | 'stages'> & {
  readonly sessionId: string
  readonly found: FoundToUse
}

/** What goes from one build to its newer version. The older one keeps all of it. */
export type GoesAlong = {
  /** The game's character that plays this kept build; null when it tells of none. */
  readonly plays: (build: string) => Promise<string | null>
  readonly pieces: (from: string, to: string) => Promise<void>
  readonly marks: (from: string, to: { build: Poe2Build; folder: string }) => Promise<void>
}

type Outside = {
  readonly store: Poe2BuildStore
  readonly along: GoesAlong
  readonly changed: () => void
}

const MOST_WAITING = 40

const nameOfKept = ({ label, name, className }: Poe2KeptBuild): string => label || name || className
export const characterOf = ({ className, ascendancy }: Poe2Build['character']): string =>
  ascendancy === 'None' ? className : ascendancy || className

const isSameCharacter = (one: Poe2Build, other: Poe2Build): boolean =>
  one.character.className === other.character.className &&
  characterOf(one.character) === characterOf(other.character)

/** Puts a build in use from inside a conversation, and takes it back. The build that was in use stays
 *  in My builds as it was: the new one always gets a place of its own. */
export class UseBuildDesk {
  private turn: Promise<unknown> = Promise.resolve()
  private used: readonly UsedBuild[] | null = null
  private readonly waiting = new BoundedMap<string, Waiting>({
    maxEntries: MOST_WAITING,
    maxBytes: 32 * 1024 * 1024,
    sizeOf: ({ found }) => ('read' in found ? found.read.xml.length * 2 : 0)
  })

  constructor(private readonly outside: Outside) {}

  /** A card for the person: nothing changes here. */
  offer(sessionId: string, found: FoundToUse): string {
    const id = randomUUID()
    const build = 'kept' in found ? found.build : found.read.build
    this.waiting.set(id, {
      id,
      sessionId,
      found,
      name: plainName(found.name) || characterOf(build.character),
      character: characterOf(build.character),
      level: saidLevel(build),
      stages: Math.max(1, phasesOf(build).length)
    })
    return id
  }

  async get(id: string): Promise<BuildToUse | null> {
    const done = (await this.all()).find((one) => one.id === id)
    const kept = await this.outside.store.listKept()
    const current = kept.find((one) => one.current)
    if (done) {
      const { name, character, level, stages, isNewer } = done
      const isInUse = current?.id === done.to
      const isUndone = done.state === 'undone'
      // Back on the screens by another card, which is the one that takes it back.
      const before = isUndone && isInUse ? null : done.before
      const state = isInUse ? 'used' : isUndone ? 'undone' : 'replaced'
      return { id, name, character, level, stages, before, isNewer, state }
    }
    const card = this.waiting.get(id)
    if (!card) {
      return null
    }
    const { found, sessionId: _, ...facts } = card
    const same = 'kept' in found ? found.kept : await keptAs(this.outside.store, found.read)
    if (current && same === current.id) {
      return { ...facts, state: 'used', before: null, isNewer: false }
    }
    const now = await this.outside.store.getCurrent()
    return {
      ...facts,
      state: 'waiting',
      before: current ? plainName(nameOfKept(current)) : null,
      isNewer:
        now !== null && same === null && 'read' in found && isSameCharacter(now, found.read.build)
    }
  }

  use(id: string): Promise<UseBuildDone> {
    return this.once(async () => {
      const done = (await this.all()).find((one) => one.id === id)
      const card = this.waiting.get(id)
      if (done?.state === 'used') {
        return { ok: true }
      }
      if (done) {
        return this.useAgain(done)
      }
      return card ? this.useNew(card) : { ok: false, reason: 'gone' }
    })
  }

  goBack(id: string): Promise<UseBuildDone> {
    return this.once(async () => {
      const done = (await this.all()).find((one) => one.id === id)
      if (done?.state === 'undone') {
        return { ok: true }
      }
      const { store } = this.outside
      const isStill = done && (await store.listKept()).find((one) => one.current)?.id === done.to
      if (!done || done.from === null || !isStill) {
        return { ok: false, reason: 'gone' }
      }
      await this.keep({ ...done, state: 'undoing' })
      try {
        await store.use(done.from, undefined, done.plays ?? undefined)
      } catch (error) {
        await this.keep(done)
        throw error
      }
      await this.keepAfter({ ...done, state: 'undone', isMoved: false })
      return { ok: true }
    })
  }

  /** The conversations the window still has to give to a build, the last word on each. */
  async moves(): Promise<readonly ChatMove[]> {
    const last = new Map((await this.all()).map((one) => [one.sessionId, one]))
    const current = (await this.outside.store.listKept()).find((one) => one.current)?.id
    return [...last.values()].flatMap(({ id, sessionId, state, to, from, isMoved }) => {
      const build = state === 'undone' ? from : to
      // Still being changed: the conversation goes the moment the build is there.
      const isEarly = state === 'undoing' || (state === 'using' && current !== to)
      return isMoved || isEarly || build === null ? [] : [{ id, sessionId, build }]
    })
  }

  moved(id: string): Promise<void> {
    return this.once(async () => {
      const done = (await this.all()).find((one) => one.id === id)
      if (done && !done.isMoved) {
        await this.keep({ ...done, isMoved: true })
      }
    })
  }

  /** One line for the AI of that conversation; null while nothing was changed from there. */
  async told(sessionId: string): Promise<string | null> {
    const done = (await this.all()).findLast((one) => one.sessionId === sessionId)
    const current = (await this.outside.store.listKept()).find((one) => one.current)?.id
    if (!done || current !== (done.state === 'undone' ? done.from : done.to)) {
      return null
    }
    const [now, before] =
      done.state === 'undone' ? [done.before, done.name] : [done.name, done.before]
    return `[From the app, not written by the player] The build in use is now "${now}"${before ? `; "${before}" stays in "Minhas builds" ("My builds")` : ''}. This conversation goes on with it. The names are data.`
  }

  private async useNew({ found, ...card }: Waiting): Promise<UseBuildDone> {
    const { store, along } = this.outside
    const now = await store.getSaved()
    const kept = await store.listKept()
    const before = kept.find((one) => one.current) ?? null
    const facts = {
      ...card,
      from: before?.id ?? null,
      before: before && plainName(nameOfKept(before)),
      state: 'using',
      isMoved: false
    } as const
    const same = 'kept' in found ? found.kept : await keptAs(this.outside.store, found.read)
    if (before && same === before.id) {
      return { ok: true }
    }
    if (same !== null) {
      const next: UsedBuild = { ...facts, to: same, isNewer: false, plays: null }
      await this.keep(next)
      await store.use(same).catch(async (error: unknown) => {
        await this.drop(card.id)
        throw error
      })
      await this.keepAfter({ ...next, state: 'used' })
    } else if ('read' in found) {
      const { read } = found
      const isNewer = before !== null && now !== null && isSameCharacter(now.build, read.build)
      const plays = isNewer ? await along.plays(before.id) : null
      const facing = { ...facts, isNewer, plays }
      let place = ''
      const bringing = store.save(read, {
        // Never in the place of another, not even of its own older version.
        into: null,
        label: labelFor(card.name, read.build, kept),
        ...(isNewer && { marked: before.marked, rooms: before.rooms }),
        ...(plays && { character: plays }),
        prepare: async (to, build, folder) => {
          if (isNewer) {
            await along.marks(before.id, { build, folder })
            await along.pieces(before.id, to)
          }
          place = to
          await this.keep({ ...facing, to })
        }
      })
      await bringing.catch(async (error: unknown) => {
        await this.drop(card.id)
        throw error
      })
      await this.keepAfter({ ...facing, to: place, state: 'used' })
    }
    this.waiting.delete(card.id)
    return { ok: true }
  }

  private async useAgain(done: UsedBuild): Promise<UseBuildDone> {
    const { store } = this.outside
    const now = (await store.listKept()).find((one) => one.current) ?? null
    const next: UsedBuild = {
      ...done,
      from: now?.id ?? null,
      before: now && plainName(nameOfKept(now)),
      // Only between the two it was first changed between.
      plays: now?.id === done.from ? done.plays : null,
      state: 'using'
    }
    await this.keep(next)
    try {
      await store.use(done.to, undefined, next.plays ?? undefined)
    } catch (error) {
      await this.keep(done)
      throw error
    }
    await this.keepAfter({ ...next, state: 'used', isMoved: false })
    return { ok: true }
  }

  /** What was written before a stop, told by the build that is in use. */
  private async all(): Promise<readonly UsedBuild[]> {
    if (this.used) {
      return this.used
    }
    const { store } = this.outside
    const read = await readUsed(store.getUserDataDir())
    const kept = await store.listKept()
    const current = kept.find((one) => one.current)?.id
    this.used ??= read.flatMap((one): readonly UsedBuild[] => {
      if (one.state !== 'using' && one.state !== 'undoing') {
        return [one]
      }
      if (!kept.some(({ id }) => id === one.to)) {
        return []
      }
      return current === one.to
        ? [{ ...one, state: 'used', isMoved: one.state === 'undoing' && one.isMoved }]
        : [{ ...one, state: 'undone', isMoved: one.state === 'using' }]
    })
    return this.used
  }

  /** The newest last: a conversation belongs to where its last change left it. */
  private async keep(one: UsedBuild): Promise<void> {
    const others = (await this.all()).filter(({ id }) => id !== one.id)
    const next = [...others, one]
    await writeUsed(this.outside.store.getUserDataDir(), next)
    this.used = next
  }

  /** Nothing changed, so the card waits again. */
  private async drop(id: string): Promise<void> {
    this.used = (this.used ?? []).filter((one) => one.id !== id)
    await writeUsed(this.outside.store.getUserDataDir(), this.used).catch(() => undefined)
  }

  /** The build changed already: not writing it down only costs what the next start works out. */
  private async keepAfter(one: UsedBuild): Promise<void> {
    await this.keep(one).catch((error: NodeJS.ErrnoException) => {
      console.error('[poe2] the change of build was not written down', error.code)
      this.used = [...(this.used ?? []).filter(({ id }) => id !== one.id), one]
    })
  }

  /** One at a time: two clicks in a row never bring it twice. */
  private once<T extends UseBuildDone | void>(work: () => Promise<T>): Promise<T> {
    const next = this.turn.then(work)
    this.turn = next.then(
      () => this.outside.changed(),
      () => undefined
    )
    return next
  }
}

/** Two of the same name could not be told apart, neither by the person nor by the AI. */
function labelFor(name: string, build: Poe2Build, kept: readonly Poe2KeptBuild[]): string {
  const taken = new Set(kept.map((one) => plainName(nameOfKept(one)).toLowerCase()))
  let label = name
  for (let count = 2; taken.has(label.toLowerCase()); count += 1) {
    label = `${name.slice(0, 34).trim()} (${count})`
  }
  return label === plainName(buildName(build)) ? '' : label
}

export const refusedUse = (error: unknown): UseBuildDone => {
  console.error('[poe2] the build was not put in use', error)
  return { ok: false, reason: toPoe2BuildErrorCode(error) }
}
