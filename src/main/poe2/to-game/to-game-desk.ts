import { lstat } from 'node:fs/promises'
import path from 'node:path'
import type {
  ToGameAnswer,
  ToGameChoice,
  ToGameChoices,
  ToGameRequest,
  ToGameSaved,
  ToGameWritten
} from '../../../shared/poe2/to-game'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { Poe2BuildStore } from '../build/build-store'
import { readPlannerFile } from '../build/planner-file'
import type { PlannerGameData } from '../build/planner-game-data'
import { whileHeld } from '../saved-data/held-files'
import { SwapHistory } from '../swap/swap-history'
import { acceptedGains } from './accepted-gains'
import { buildFileName, digestAt, digestOf, FileInTheWay, putFile } from './game-file'
import type { GamePlace } from './game-place'
import { plannedFile, type PlannedFile } from './planner-text'
import { toGameChoices } from './to-game-choices'
import { whichBuild, type KeptIds, type WhichBuild } from './which-build'
import { isOfFamily, placeOf, WrittenFiles, type WrittenFile } from './written-files'

const MOST_COPIES = 99

export type ToGameDeskOptions = {
  readonly store: Pick<Poe2BuildStore, 'getCurrent' | 'getCurrentXml' | 'folder'> & KeptIds
  readonly gameData: () => Promise<PlannerGameData>
  /** The game's tree; without it the points only have the levels of their stage. */
  readonly tree: () => Promise<Poe2CompactTree | null>
  readonly place: GamePlace
}

/** The folder the person picks in the system's window; null when they close it. */
type PickFolder = () => Promise<string | null>

type Asked = { readonly filePath: string; readonly found: string }
type Planned = {
  readonly file: PlannedFile
  readonly which: WhichBuild
  readonly hasTree: boolean
  /** It came from the game's own planner, and is there already. */
  readonly isOfGame: boolean
}
type Place = { readonly folder: string; readonly filePath?: string; readonly replaces?: string }

/** Writes the current build as a file of the game's planner, where the person took it. Without their
 *  press it only touches a file they took there, still as the app left it. The window never names a
 *  place, and the AI has no way here. */
export class ToGameDesk {
  private readonly files: WrittenFiles
  private readonly swaps: SwapHistory
  /** What the last `save` asked about, and what was there then. */
  private asked: Asked | null = null
  private working = false
  private readonly choices: ReturnType<typeof toGameChoices>
  /** Offered since the app opened: on the screen until the person answers. */
  private readonly offering = new Set<string>()

  constructor(private readonly options: ToGameDeskOptions) {
    const folder = options.store.getUserDataDir()
    this.files = new WrittenFiles(folder)
    this.choices = toGameChoices(folder)
    this.swaps = new SwapHistory(() => options.store.folder())
  }

  private async planned(): Promise<Planned | null> {
    const { store, gameData, tree } = this.options
    const build = await store.getCurrent()
    if (!build) {
      return null
    }
    const xml = await store.getCurrentXml()
    const behind = xml === null ? [] : await this.swaps.behind(xml)
    const gains = acceptedGains(behind.map(({ card }) => card))
    const inTree = await tree().catch(() => null)
    const file = plannedFile(build, await gameData(), gains, inTree)
    return (
      file && {
        file,
        which: await whichBuild(store, build),
        hasTree: inTree !== null,
        isOfGame: build.source.kind === 'planner'
      }
    )
  }

  private async writtenOf(
    last: WrittenFile | null,
    which: WhichBuild,
    look: string
  ): Promise<ToGameWritten | null> {
    const found = last && (await whileHeld(() => digestAt(last.path)).catch(() => null))
    return last && found !== null
      ? {
          fileName: path.basename(last.path),
          isOld: last.look !== look,
          follows: await this.goesAlong(last, which),
          isTouched: found !== last.digest
        }
      : null
  }

  /** Not through a link either, which may have taken the place of the folder since. */
  private async goesAlong(file: WrittenFile, which: WhichBuild): Promise<boolean> {
    return (
      file.follows === true &&
      isOfFamily(file, which) &&
      (await this.choices.read()).follows &&
      (await lstat(path.dirname(file.path)).then(
        (folder) => folder.isDirectory(),
        () => false
      ))
    )
  }

  async look(): Promise<ToGameAnswer> {
    const planned = await this.planned()
    if (!planned) {
      return null
    }
    const { file, which, isOfGame } = planned
    // Undefined when what was written cannot be known now: that is not "never".
    const last = await this.files.lastOf(which).catch(() => undefined)
    const [written, place, { offers, offered, follows }] = await Promise.all([
      this.writtenOf(last ?? null, which, file.look.id),
      this.options.place.find().catch(() => null),
      this.choices.read()
    ])
    const { id, family } = which
    const isNew = id !== null && (this.offering.has(id) || !offered.some((one) => family.has(one)))
    return {
      ...file.look,
      written,
      hasPlace: place !== null,
      mayFollow: follows,
      offers: offers && isNew && last === null && !isOfGame && place !== null
    }
  }

  async getChoices(): Promise<ToGameChoices> {
    return { follows: (await this.choices.read()).follows }
  }

  async choose(choice: ToGameChoice): Promise<ToGameChoices> {
    const build = await this.options.store.getCurrent()
    const which = build && (await whichBuild(this.options.store, build))
    if (choice === 'leave-file') {
      const last = which && (await this.files.lastOf(which))
      if (last) {
        await this.files.keep({ ...last, follows: false })
      }
    } else {
      if (choice === 'offered' && which?.id) {
        this.offering.add(which.id)
      }
      await this.choices.choose(choice, which?.id ?? null)
    }
    return this.getChoices()
  }

  async save(request: ToGameRequest, pickFolder: PickFolder): Promise<ToGameSaved> {
    // The system's window is open, or a file is being written.
    if (this.working) {
      return { status: 'cancelled' }
    }
    this.working = true
    try {
      return await this.saveOne(request, pickFolder)
    } catch (error) {
      console.error('[poe2] the build was not written for the game', error)
      return { status: 'failed' }
    } finally {
      this.working = false
    }
  }

  private async saveOne(
    { id, notes, to }: ToGameRequest,
    pickFolder: PickFolder
  ): Promise<ToGameSaved> {
    const { asked } = this
    const isPressed = to !== 'follow'
    if (isPressed) {
      this.asked = null
    }
    const place = await this.placeFor(to, asked, pickFolder)
    if (place === null) {
      return { status: 'cancelled' }
    }
    // Read after the system's window closed: the build may have changed behind it.
    const planned = await this.planned()
    if (planned?.file.look.id !== id) {
      return { status: 'build-changed' }
    }
    const { file, which, hasTree } = planned
    // Without the tree the levels would be other ones: the file waits for it.
    if (!isPressed && !hasTree) {
      return { status: 'cancelled' }
    }
    const filePath = place.filePath ?? path.join(place.folder, buildFileName(file.look.name))
    const found = await whileHeld(() => digestAt(filePath))
    // What is no plain file is never replaced, whatever the answer.
    if (found === 'other' && place.replaces === found) {
      return { status: 'failed' }
    }
    // Not knowing whose it is, a press only asks before it touches it.
    const last = await this.files.at(filePath).catch(() => null)
    if (!isPressed && !(await this.mayFollow(last, which, found))) {
      return { status: 'cancelled' }
    }
    // One link brought twice is two builds: only what 0.9.0 wrote has nothing better to tell by.
    const isOwn =
      last !== null &&
      (isOfFamily(last, which) || (last.build === undefined && last.owner === which.owner))
    if (found !== null && found !== place.replaces && !(isOwn && found === last.digest)) {
      return this.ask(filePath, found)
    }
    const text = file.write(notes)
    // Never a file the app itself could not read.
    readPlannerFile(text)
    try {
      await whileHeld(() => putFile(filePath, text, found))
    } catch (error) {
      const now = error instanceof FileInTheWay ? await digestAt(filePath) : null
      if (now === null) {
        throw error
      }
      return isPressed ? this.ask(filePath, now) : { status: 'cancelled' }
    }
    // The file is there already: the next time the app only asks before it touches it.
    await this.files
      .keep({
        path: filePath,
        digest: digestOf(text),
        look: id,
        owner: which.owner,
        ...(which.id !== null && { build: which.id, follows: true })
      })
      .catch((error: unknown) => console.error('[poe2] where the build went was not kept', error))
    const inGame = await this.options.place.find().catch(() => null)
    return {
      status: 'saved',
      fileName: path.basename(filePath),
      isInGame: inGame !== null && placeOf(inGame) === placeOf(path.dirname(filePath))
    }
  }

  /** Nobody pressed: only a file the person took to the game, still there and as the app left it. */
  private async mayFollow(
    last: WrittenFile | null,
    which: WhichBuild,
    found: string | null
  ): Promise<boolean> {
    return last !== null && found === last.digest && (await this.goesAlong(last, which))
  }

  private ask(filePath: string, found: string): ToGameSaved {
    this.asked = { filePath, found }
    return { status: 'asks', fileName: path.basename(filePath) }
  }

  private async placeFor(
    to: ToGameRequest['to'],
    asked: Asked | null,
    pickFolder: PickFolder
  ): Promise<Place | null> {
    if (to === 'folder' || to === 'game') {
      const folder = await (to === 'game' ? this.options.place.open() : pickFolder())
      return folder === null ? null : { folder }
    }
    if (to === 'same' || to === 'follow') {
      const { store } = this.options
      const build = await store.getCurrent()
      const last = build && (await this.files.lastOf(await whichBuild(store, build)))
      return last && { folder: path.dirname(last.path), filePath: last.path }
    }
    if (!asked) {
      return null
    }
    const { filePath, found } = asked
    const folder = path.dirname(filePath)
    if (to === 'replace') {
      return { folder, filePath, replaces: found }
    }
    const name = path.basename(filePath, '.build')
    for (let copy = 2; copy <= MOST_COPIES; copy += 1) {
      const beside = path.join(folder, `${name} (${copy}).build`)
      if ((await digestAt(beside)) === null) {
        return { folder, filePath: beside }
      }
    }
    return null
  }
}
