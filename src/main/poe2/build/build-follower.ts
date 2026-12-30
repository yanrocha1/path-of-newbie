import { toPoe2BuildErrorCode, type Poe2Build } from '../../../shared/poe2/build'
import type {
  FollowState,
  FollowTaken,
  FollowTrouble,
  NotFollowed
} from '../../../shared/poe2/followed-build'
import { bringIn } from './bring-in'
import {
  readFollow,
  saveChoice,
  saveFollow,
  warn,
  type FollowedFile,
  type LeftFile
} from './follow-file'
import {
  afterUndoing,
  buildIn,
  cameIn,
  newlyFollowed,
  newsIn,
  type PendingBuild,
  type ReadBuild
} from './follow-news'
import { followState, type FollowerParts } from './follow-state'
import { FileLook, FOLLOW_PACE, type FollowPace } from './file-look'
import { forgetIfGone } from './kept-list'
import { isPlannerFile } from './pob-file'
import { isStamp, PatientReader } from './pob-file-stamp'
import { contentKey } from './same-build'

const READ_TRIES = 4

/**
 * Follows the one Path of Building file the build on the screen came from. It only reads, and it
 * never changes the build by itself: it says there is another one, and the window takes it when no
 * answer is being written.
 */
export class BuildFollower {
  private readonly parts: FollowerParts
  private readonly pace: FollowPace
  /** One choice for every build. */
  private on = true
  /** Of the build on the screen: each one has a file of its own to follow. */
  private folder: string | null = null
  private followed: FollowedFile | null = null
  private left: LeftFile | null = null
  /** The build here as it was the last time it changed. */
  private here: { build: Poe2Build; xml: string } | null = null
  private trouble: FollowTrouble | null = null
  private pending: PendingBuild | null = null
  private closed = false
  /** The person asked for the file, also the content they refused. */
  private isAsked = false
  private readonly disk: PatientReader
  private readonly looking: FileLook
  private lastTurn: Promise<unknown>

  constructor(parts: FollowerParts) {
    this.parts = parts
    this.pace = { ...FOLLOW_PACE, ...parts.pace }
    this.disk = new PatientReader({ look: this.pace.answer, read: this.pace.read })
    this.looking = new FileLook({
      pace: this.pace,
      disk: this.disk,
      place: () => (this.on && !this.closed && this.followed?.place) || null,
      inTurn: (task) => this.inTurn(task),
      read: (stamp, isStill) => this.read(stamp, isStill),
      say: (trouble) => this.say(trouble),
      hasTrouble: () => this.trouble !== null
    })
    this.lastTurn = readFollow(parts.store.getUserDataDir()).then(async ({ on }) => {
      this.on = on
      await this.buildChanged().catch(warn)
      this.looking.wake(0)
    })
    this.lastTurn.catch(warn)
    parts.store.subscribe(() => void this.inTurn(() => this.buildChanged()))
  }

  state(): FollowState {
    const { on, followed, left, trouble, pending } = this
    return followState({ on, followed, left }, trouble, pending)
  }

  get(): Promise<FollowState> {
    return this.inTurn(async () => this.state())
  }

  /** The build just imported came from here. A link, or a file of another PC, is not followed. */
  follow(place: string, build: Poe2Build, xml: string): Promise<void> {
    return this.inTurn(async () => {
      const why = isPlannerFile(place) ? 'planner' : 'place'
      if (why === 'planner' || (await this.disk.isElsewhere(place))) {
        return this.leave(build, why)
      }
      return this.begin(place, build, contentKey(xml))
    })
  }

  private async begin(place: string, { source }: Poe2Build, content: string): Promise<void> {
    await this.goToBuild()
    if ((await this.parts.store.getCurrent())?.source.importedAt !== source.importedAt) {
      return
    }
    this.goOnWith(newlyFollowed(place, source.importedAt, content))
    this.here = await this.current()
    // Not kept, it is still followed until the app closes.
    await this.keepState().catch(warn)
    this.looking.wake(0)
  }

  /** The build just imported came from a file the app cannot look at again. */
  cannotFollow(build: Poe2Build, why: NotFollowed): Promise<void> {
    return this.inTurn(() => this.leave(build, why))
  }

  private async leave({ source }: Poe2Build, why: NotFollowed): Promise<void> {
    await this.goToBuild()
    if ((await this.parts.store.getCurrent())?.source.importedAt === source.importedAt) {
      this.goOnWith(null, { of: source.importedAt, why })
      await this.keepState().catch(warn)
    }
  }

  setOn(on: boolean): Promise<FollowState> {
    return this.inTurn(async () => {
      this.on = on
      if (!on) {
        this.pending = null
        this.trouble = null
      }
      this.looking.done = ''
      await saveChoice(this.parts.store.getUserDataDir(), on)
      await this.keepState()
      this.looking.wake(0)
      return this.state()
    })
  }

  /** Also gives again what the person did not want before: now they ask. */
  readNow(): Promise<FollowState> {
    return this.inTurn(async () => {
      if (this.followed) {
        this.trouble = null
        this.isAsked = true
        await this.readTries().finally(() => (this.isAsked = false))
        this.tell()
      }
      return this.state()
    })
  }

  /** It may be asked for in the middle of a saving. */
  private async readTries(): Promise<void> {
    for (let left = READ_TRIES; left > 0 && this.followed; left -= 1) {
      const stamp = await this.disk.stamp(this.followed.place)
      if (!isStamp(stamp)) {
        return this.say(stamp as FollowTrouble)
      }
      await this.read(stamp, left === 1)
      if (this.looking.done === stamp || this.trouble) {
        return
      }
      await new Promise((resolve) => setTimeout(resolve, this.pace.settle))
    }
  }

  take(id: string): Promise<FollowTaken> {
    return this.inTurn(async () => {
      const { pending, followed } = this
      if (pending?.news.id !== id || !followed) {
        return 'stale'
      }
      const { taken, beside } = await bringIn(this.parts.store, pending, followed.place)
      if (pending.news.isOther) {
        await (beside ? this.begin(followed.place, beside, pending.content) : this.goToBuild())
      } else if (taken === 'done') {
        // Only now: closed before this, the app finds the news again.
        this.followed = cameIn(followed, pending.content)
        this.here = pending
        this.pending = null
        await this.keepState().catch(warn)
      }
      return taken
    })
  }

  keep(id: string): Promise<void> {
    return this.inTurn(async () => {
      const { pending, followed } = this
      if (pending?.news.id === id && followed) {
        const refusedFor = pending.news.missing.map((swap) => swap.id)
        this.followed = { ...followed, refused: pending.content, refusedFor }
        this.pending = null
        await this.keepState()
      }
    })
  }

  close(): void {
    this.closed = true
    this.looking.wake(0)
  }

  private async current(): Promise<{ build: Poe2Build; xml: string } | null> {
    const build = await this.parts.store.getCurrent()
    const xml = build && (await this.parts.store.getCurrentXml())
    return build && xml && build.source.importedAt === this.followed?.of ? { build, xml } : null
  }

  /** Another build came to the screen: its own file is followed, and the other one's rests. */
  private async goToBuild(): Promise<void> {
    const folder = await this.parts.store.folder()
    if (folder === this.folder) {
      return
    }
    const { followed, left } = await readFollow(folder)
    this.goOnWith(followed, left)
    const before = this.folder
    this.folder = folder
    this.here = null
    if (before !== null) {
      this.tell()
      this.looking.wake(0)
      await forgetIfGone(before)
    }
  }

  private async buildChanged(): Promise<void> {
    await this.goToBuild()
    const { followed, here } = this
    if (!followed && !this.left) {
      return
    }
    const now = await this.current()
    this.here = now
    const shown = (await this.parts.store.getCurrent())?.source.importedAt
    if ((this.left && shown !== this.left.of) || (followed && !now)) {
      // Of a build that is not here any more.
      this.goOnWith(null)
      await this.keepState()
    }
    if (!this.followed || !now) {
      return
    }
    const undone = here && (await afterUndoing(this.followed, here, now, this.parts.behind))
    if (undone) {
      this.followed = undone
      await this.keepState().catch(warn)
    }
    if (this.pending && this.pending.over !== now.xml) {
      // A swap was accepted, or taken back, meanwhile.
      await this.compare(this.pending)
      this.tell()
    } else if (undone?.refused) {
      this.looking.done = ''
      this.looking.wake(0)
    }
  }

  private goOnWith(followed: FollowedFile | null, left: LeftFile | null = null): void {
    this.followed = followed
    this.left = left
    this.pending = null
    this.trouble = null
    this.looking.forget()
  }

  /** `isStill`: it stood as it is for long enough to say that it is damaged. */
  private async read(stamp: string, isStill: boolean): Promise<void> {
    const { followed } = this
    const current = await this.current()
    if (!followed || !current) {
      return
    }
    let xml: string
    try {
      xml = await this.disk.read(followed.place)
    } catch (error) {
      if (isStill) {
        const isTooLarge = toPoe2BuildErrorCode(error) === 'too-large'
        this.looking.done = isTooLarge ? stamp : ''
        this.say(isTooLarge ? 'damaged' : 'unreadable')
      }
      return
    }
    if ((await this.disk.stamp(followed.place)) !== stamp) {
      return
    }
    const read = buildIn(xml, followed)
    if (!read) {
      if (isStill) {
        this.looking.done = stamp
        this.say('damaged')
      }
      return
    }
    this.trouble = null
    await this.compare(read)
    this.looking.done = stamp
    await this.keepState().catch(warn)
  }

  private async compare(read: ReadBuild): Promise<void> {
    const { followed } = this
    const current = await this.current()
    this.pending = null
    if (followed && current) {
      const asked = this.isAsked ? { ...followed, refused: null } : followed
      const found = await newsIn(read, asked, current, this.parts.behind)
      if (typeof found === 'object') {
        this.pending = found
      } else if (found !== 'refused') {
        const { base, undone } = followed
        this.followed = { ...cameIn(followed, read.content), base, undone }
      }
    }
  }

  private say(trouble: FollowTrouble): void {
    if (this.trouble !== trouble) {
      this.trouble = trouble
      this.tell()
    }
  }

  private tell(): void {
    this.parts.changed(this.state())
  }

  /** Tells the window even when the disk refuses. */
  private async keepState(): Promise<void> {
    this.tell()
    const { on, followed, left } = this
    await saveFollow(this.folder ?? (await this.parts.store.folder()), { on, followed, left })
  }

  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    const turn = this.lastTurn.then(task, task)
    this.lastTurn = turn.catch(() => undefined)
    return turn
  }
}
