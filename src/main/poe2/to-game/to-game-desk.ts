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
import { whichBuild, type WhichBuild } from './which-build'
import { isOfFamily, placeOf, WrittenFiles, type WrittenFile } from './written-files'

const MOST_COPIES = 99

export type ToGameDeskOptions = {
  readonly store: Pick<
    Poe2BuildStore,
    'getCurrent' | 'getCurrentXml' | 'getUserDataDir' | 'folder' | 'listKept'
  >
  readonly gameData: () => Promise<PlannerGameData>
  /** The game's tree; without it the points only have the levels of their stage. */
  readonly tree: () => Promise<Poe2CompactTree | null>
  readonly place: GamePlace
}

/** The folder the person picks in the system's window; null when they close it. */
type PickFolder = () => Promise<string | null>

type Asked = { readonly filePath: string; readonly found: string }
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

  private async planned(): Promise<{ file: PlannedFile; which: WhichBuild } | null> {
    const { store, gameData, tree } = this.options
    const build = await store.getCurrent()
    if (!build) {
      return null
    }
    const xml = await store.getCurrentXml()
    const behind = xml === null ? [] : await this.swaps.behind(xml)
    const gains = acceptedGains(behind.map(({ card }) => card))
    const file = plannedFile(build, await gameData(), gains, await tree().catch(() => null))
    return file && { file, which: await whichBuild(store, build) }
  }

  private async writtenOf(which: WhichBuild, look: string): Promise<ToGameWritten | null> {
    const last = await this.files.lastOf(which)
    const found = last && (await digestAt(last.path).catch(() => null))
    return last && found !== null
      ? {
          fileName: path.basename(last.path),
          isOld: last.look !== look,
          follows: this.goesAlong(last, which) && (await this.choices.read()).follows,
          isTouched: found !== last.digest
        }
      : null
  }

  private readonly goesAlong = (file: WrittenFile, which: WhichBuild): boolean =>
    file.follows === true && isOfFamily(file, which)

  async look(): Promise<ToGameAnswer> {
    const planned = await this.planned()
    if (!planned) {
      return null
    }
    const { file, which } = planned
    const [written, place, { offers, offered, follows }] = await Promise.all([
      this.writtenOf(which, file.look.id),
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
      offers: offers && isNew && written === null && place !== null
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
    const { file, which } = planned
    const filePath = place.filePath ?? path.join(place.folder, buildFileName(file.look.name))
    const found = await whileHeld(() => digestAt(filePath))
    // What is no plain file is never replaced, whatever the answer.
    if (found === 'other' && place.replaces === found) {
      return { status: 'failed' }
    }
    const last = await this.files.at(filePath)
    if (!isPressed && !(await this.mayFollow(last, which, found))) {
      return { status: 'cancelled' }
    }
    const isOwn = last !== null && (isOfFamily(last, which) || last.owner === which.owner)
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
    return (
      last !== null &&
      found === last.digest &&
      this.goesAlong(last, which) &&
      (await this.choices.read()).follows
    )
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
