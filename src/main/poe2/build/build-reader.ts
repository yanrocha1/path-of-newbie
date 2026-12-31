import { randomUUID } from 'node:crypto'
import { open, type FileHandle } from 'node:fs/promises'
import path from 'node:path'
import {
  isPoe2BuildError,
  layOut,
  Poe2BuildError,
  toJoin,
  type Laid,
  type PartFacts
} from '../../../shared/poe2/build'
import type { ReadBuild } from './build-files'
import { MAX_PLANNER_FILE_BYTES, MAX_POB_XML_BYTES } from './build-limits'
import { fetchPobBuildCode, type FetchPobBuildDeps } from './build-links'
import { aloneAs, buildOfParts, factsOfText, type PartFile, type PartText } from './part-files'
import type { PlannerGameData } from './planner-game-data'
import { decodePobCode } from './pob-decode'
import { isPlannerFile } from './pob-file'
import { parsePob2Xml } from './pob-parser'

export type LaidFiles = Laid<PartText & PartFacts & { readonly at?: number }>

/** Reads what the person brings: a code, a link or a file. It keeps nothing. */
export class BuildReader {
  constructor(
    private readonly options: {
      readonly now: () => string
      readonly fetchDeps?: FetchPobBuildDeps
      /** What the ids in a file of the game's planner mean. */
      readonly plannerData?: () => Promise<PlannerGameData>
    }
  ) {}

  async code(rawCode: string): Promise<ReadBuild> {
    // The whole text of a .build file, copied instead of the file.
    if (/^\uFEFF?\s*\{/.test(rawCode)) {
      return this.planner(rawCode, '')
    }
    const xml = decodePobCode(rawCode)
    const build = parsePob2Xml(xml, {
      kind: 'code',
      importedAt: this.options.now()
    })
    return { build, xml }
  }

  async link(rawUrl: string): Promise<ReadBuild> {
    const { resolved, code } = await fetchPobBuildCode(rawUrl, this.options.fetchDeps)
    const xml = decodePobCode(code)
    const build = parsePob2Xml(xml, {
      kind: 'link',
      importedAt: this.options.now(),
      site: resolved.site,
      url: resolved.displayUrl
    })
    return { build, xml }
  }

  /** A file the person chose. Its ending says what it is, and its size is known before it is read. */
  async file(filePath: string): Promise<ReadBuild> {
    const isPlanner = isPlannerFile(filePath)
    let handle: FileHandle
    try {
      handle = await open(filePath, 'r')
    } catch (error) {
      throw new Poe2BuildError('invalid-code', 'build file could not be read', { cause: error })
    }
    let text: string
    try {
      const info = await handle.stat()
      if (!info.isFile()) {
        throw new Poe2BuildError('invalid-code', 'selected path is not a file')
      }
      if (info.size > (isPlanner ? MAX_PLANNER_FILE_BYTES : MAX_POB_XML_BYTES)) {
        throw new Poe2BuildError('too-large', 'selected file exceeds size limit')
      }
      text = await handle.readFile('utf8')
    } catch (error) {
      throw isPoe2BuildError(error)
        ? error
        : new Poe2BuildError('invalid-code', 'failed to read selected file', { cause: error })
    } finally {
      await handle.close()
    }
    return this.text(text, path.basename(filePath))
  }

  /** The build in the text of a file, by the ending of its name: the game's planner's, or Path of
   *  Building's. */
  async text(text: string, fileName: string, guide = ''): Promise<ReadBuild> {
    const importedAt = this.options.now()
    return isPlannerFile(fileName)
      ? this.planner(text, fileName, guide)
      : { build: parsePob2Xml(text, { kind: 'file', importedAt, fileName }), xml: text }
  }

  private gameData(): Promise<PlannerGameData> {
    const { plannerData } = this.options
    if (!plannerData) {
      throw new Poe2BuildError('bad-file', 'no game data to read planner files with')
    }
    return plannerData()
  }

  private async planner(text: string, fileName: string, guide = ''): Promise<ReadBuild> {
    const game = await this.gameData()
    return this.parts([aloneAs({ id: randomUUID(), fileName, guide, text }, game)])
  }

  /** Several files of the game's planner that came together, each at the level it says. */
  async phases(files: readonly PartText[]): Promise<ReadBuild> {
    const laid = await this.laid(files, [])
    if (laid.others.length > 0) {
      throw new Poe2BuildError('bad-file', 'these phases are not of one build')
    }
    return this.joined(laid)
  }

  /** The files as the screen lays them out before the person presses the button; `picked` as there. */
  async laid(
    files: readonly (PartText & { readonly at?: number })[],
    picked: readonly string[]
  ): Promise<LaidFiles> {
    const game = await this.gameData()
    return layOut(
      files.map((file) => ({ ...file, ...factsOfText(file, game) })),
      { said: {}, picked }
    )
  }

  joined({ parts }: LaidFiles): Promise<ReadBuild> {
    return this.parts(
      toJoin(parts).map(({ id, fileName, guide, text, level, by, used, made }) => {
        const file: PartFile = { id, fileName, guide, text, level, by, used }
        return made === undefined ? file : { ...file, made }
      })
    )
  }

  async parts(files: readonly PartFile[]): Promise<ReadBuild> {
    const importedAt = this.options.now()
    const { xml, ...made } = buildOfParts(files, await this.gameData())
    const [first] = files.toSorted((a, b) => a.level - b.level)
    const fileName =
      files.length > 1 && made.title ? `${made.title}.build` : (first?.fileName ?? '')
    const source = {
      kind: 'planner',
      importedAt,
      fileName,
      ...made
    } as const
    return { build: parsePob2Xml(xml, source), xml, files }
  }
}
