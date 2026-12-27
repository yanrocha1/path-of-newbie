import path from 'node:path'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { ToGameAnswer, ToGameRequest, ToGameSaved } from '../../../shared/poe2/to-game'
import type { Poe2BuildStore } from '../build/build-store'
import { readPlannerFile } from '../build/planner-file'
import type { PlannerGameData } from '../build/planner-game-data'
import { SwapHistory } from '../swap/swap-history'
import { acceptedGains } from './accepted-gains'
import { buildFileName, digestAt, digestOf, FileInTheWay, putFile } from './game-file'
import { nameOf, plannedFile, type PlannedFile } from './planner-text'
import { WrittenFiles } from './written-files'

const MOST_COPIES = 99

export type ToGameDeskOptions = {
  readonly store: Pick<Poe2BuildStore, 'getCurrent' | 'getCurrentXml' | 'getUserDataDir' | 'folder'>
  readonly gameData: () => Promise<PlannerGameData>
}

/** The folder the person picks in the system's window; null when they close it. */
type PickFolder = () => Promise<string | null>

/** Two builds of one ascendancy are still two: a pasted code has only the moment it came to tell it by. */
const ownerOf = (build: Poe2Build): string => {
  const { character, source } = build
  const link = source.kind === 'link' ? source.url : source.kind === 'code' ? source.importedAt : ''
  return [character.className, character.ascendancy, nameOf(build), link].join('\n').toLowerCase()
}

/** Writes the current build as a file of the game's planner, only when the person presses the button
 *  and only where they said. The window never names a place, and the AI has no way here. */
export class ToGameDesk {
  private readonly files: WrittenFiles
  private readonly swaps: SwapHistory
  /** What the last `save` asked about, and what was there then. */
  private asked: { filePath: string; found: string } | null = null
  private working = false

  constructor(private readonly options: ToGameDeskOptions) {
    const folder = options.store.getUserDataDir()
    this.files = new WrittenFiles(folder)
    this.swaps = new SwapHistory(() => options.store.folder())
  }

  private async planned(): Promise<{ file: PlannedFile; owner: string } | null> {
    const { store, gameData } = this.options
    const build = await store.getCurrent()
    if (!build) {
      return null
    }
    const xml = await store.getCurrentXml()
    const behind = xml === null ? [] : await this.swaps.behind(xml)
    const file = plannedFile(build, await gameData(), acceptedGains(behind.map(({ card }) => card)))
    return file && { file, owner: ownerOf(build) }
  }

  async look(): Promise<ToGameAnswer> {
    const planned = await this.planned()
    if (!planned) {
      return null
    }
    const { look } = planned.file
    const last = await this.files.lastOf(planned.owner)
    const isThere = last !== null && (await digestAt(last.path).catch(() => null)) !== null
    return {
      ...look,
      written:
        last && isThere
          ? { fileName: path.basename(last.path), isOld: last.look !== look.id }
          : null
    }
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
    this.asked = null
    const place = await this.placeFor(to, asked, pickFolder)
    if (place === null) {
      return { status: 'cancelled' }
    }
    // Read after the system's window closed: the build may have changed behind it.
    const planned = await this.planned()
    if (planned?.file.look.id !== id) {
      return { status: 'build-changed' }
    }
    const { file, owner } = planned
    const filePath = place.filePath ?? path.join(place.folder, buildFileName(file.look.name))
    const found = await digestAt(filePath)
    // What is no plain file is never replaced, whatever the answer.
    if (found === 'other' && place.replaces === found) {
      return { status: 'failed' }
    }
    const last = await this.files.at(filePath)
    const own = last?.owner === owner ? last.digest : undefined
    if (found !== null && found !== place.replaces && found !== own) {
      return this.ask(filePath, found)
    }
    const text = file.write(notes)
    // Never a file the app itself could not read.
    readPlannerFile(text)
    try {
      await putFile(filePath, text, found)
    } catch (error) {
      const now = error instanceof FileInTheWay ? await digestAt(filePath) : null
      if (now === null) {
        throw error
      }
      return this.ask(filePath, now)
    }
    // The file is there already: the next time the app only asks before it touches it.
    await this.files
      .keep({ path: filePath, digest: digestOf(text), look: id, owner })
      .catch((error: unknown) => console.error('[poe2] where the build went was not kept', error))
    return { status: 'saved', fileName: path.basename(filePath) }
  }

  private ask(filePath: string, found: string): ToGameSaved {
    this.asked = { filePath, found }
    return { status: 'asks', fileName: path.basename(filePath) }
  }

  private async placeFor(
    to: ToGameRequest['to'],
    asked: { filePath: string; found: string } | null,
    pickFolder: PickFolder
  ): Promise<{ folder: string; filePath?: string; replaces?: string } | null> {
    if (to === 'folder') {
      const folder = await pickFolder()
      return folder === null ? null : { folder }
    }
    if (to === 'same') {
      const build = await this.options.store.getCurrent()
      const last = build && (await this.files.lastOf(ownerOf(build)))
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
