import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const POE2_VERSION_FILE = 'poe2-new-version.json'

export type VersionMemory = {
  readonly on: boolean
  /** When the app last asked by itself or was told to, also when it got no answer. */
  readonly askedAt: number | null
  /** The public file as it came, read again with the same care each time. */
  readonly found: string | null
  /** The version whose notice the person closed. */
  readonly told: string | null
}

const NEW: VersionMemory = { on: true, askedAt: null, found: null, told: null }

export async function readVersionMemory(folder: string): Promise<VersionMemory> {
  try {
    const saved: unknown = JSON.parse(await readFile(join(folder, POE2_VERSION_FILE), 'utf8'))
    const { on, askedAt, found, told } = (saved ?? {}) as Record<string, unknown>
    return {
      on: on !== false,
      askedAt: typeof askedAt === 'number' ? askedAt : null,
      found: typeof found === 'string' ? found : null,
      told: typeof told === 'string' ? told : null
    }
  } catch (error) {
    // There, and it does not open now: the person may have turned this off, so nobody is asked.
    const isNew = error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { ...NEW, on: isNew }
  }
}

export async function saveVersionMemory(folder: string, memory: VersionMemory): Promise<void> {
  const path = join(folder, POE2_VERSION_FILE)
  await writeFile(`${path}.tmp`, JSON.stringify(memory))
  await rename(`${path}.tmp`, path)
}
