import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { putInPlace, readText } from '../saved-data/held-files'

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
}

function isWritten(value: unknown): value is WrittenFile {
  const file: Partial<Record<keyof WrittenFile, unknown>> =
    value && typeof value === 'object' ? value : {}
  return (
    typeof file.path === 'string' &&
    path.isAbsolute(file.path) &&
    typeof file.digest === 'string' &&
    typeof file.look === 'string' &&
    typeof file.owner === 'string'
  )
}

const placeOf = (filePath: string): string =>
  process.platform === 'win32' ? path.resolve(filePath).toLowerCase() : path.resolve(filePath)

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
    } catch {
      return []
    }
  }

  async lastOf(owner: string): Promise<WrittenFile | null> {
    return (await this.read()).find((file) => file.owner === owner) ?? null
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
