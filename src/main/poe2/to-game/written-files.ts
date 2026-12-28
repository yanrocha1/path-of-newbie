import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isMissing, putInPlace, readText } from '../saved-data/held-files'
import type { WhichBuild } from './which-build'

export const POE2_TO_GAME_FILE = 'poe2-to-game.json'
const MOST_KEPT = 30

/** A file the app wrote for the game. It never leaves the main process: it says where it is. */
export type WrittenFile = {
  readonly path: string
  /** Of the whole file, to know it is still as the app left it. */
  readonly digest: string
  /** The look it was written from. */
  readonly look: string
  /** The build it is of, as to-game-desk.ts tells one from another. */
  readonly owner: string
  /** The kept build it is of. Files 0.9.0 wrote have none, and do not follow. */
  readonly build?: string
  /** The person took it to the game, and with that let the file go along with the build. */
  readonly follows?: boolean
}

function isWritten(value: unknown): value is WrittenFile {
  const file: Partial<Record<keyof WrittenFile, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    typeof file.path === 'string' &&
    path.isAbsolute(file.path) &&
    /[^\\/]\.build$/i.test(file.path) &&
    typeof file.digest === 'string' &&
    typeof file.look === 'string' &&
    typeof file.owner === 'string' &&
    ['undefined', 'string'].includes(typeof file.build) &&
    ['undefined', 'boolean'].includes(typeof file.follows)
  )
}

export const placeOf = (filePath: string): string =>
  process.platform === 'win32' ? path.resolve(filePath).toLowerCase() : path.resolve(filePath)

export const isOfFamily = ({ build }: WrittenFile, { family }: WhichBuild): boolean =>
  build !== undefined && family.has(build)

/** Newest first. */
export class WrittenFiles {
  private readonly filePath: string

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, POE2_TO_GAME_FILE)
  }

  private async read(): Promise<readonly WrittenFile[]> {
    try {
      const saved: unknown = JSON.parse(await readText(this.filePath))
      return Array.isArray(saved) ? saved.filter(isWritten) : []
    } catch (error) {
      // One that is there and cannot be read is not an empty one: the next write would go over it.
      if (isMissing(error) || error instanceof SyntaxError) {
        return []
      }
      throw error
    }
  }

  async lastOf(build: WhichBuild): Promise<WrittenFile | null> {
    const all = await this.read()
    return (
      // Two versions may each have a file of its own.
      all.find((file) => file.build !== undefined && file.build === build.id) ??
      all.find((file) => isOfFamily(file, build)) ??
      all.find((file) => file.owner === build.owner) ??
      null
    )
  }

  async at(filePath: string): Promise<WrittenFile | null> {
    return (await this.read()).find((file) => placeOf(file.path) === placeOf(filePath)) ?? null
  }

  async keep(file: WrittenFile): Promise<void> {
    const others = (await this.read()).filter((one) => placeOf(one.path) !== placeOf(file.path))
    const temporary = `${this.filePath}.${randomUUID()}.tmp`
    try {
      await writeFile(temporary, JSON.stringify([file, ...others].slice(0, MOST_KEPT)), 'utf8')
      await putInPlace(temporary, this.filePath)
    } finally {
      await rm(temporary, { force: true }).catch(() => undefined)
    }
  }
}
