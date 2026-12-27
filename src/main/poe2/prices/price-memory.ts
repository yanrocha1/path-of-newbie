import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const FILE = 'poe2-prices.json'

export type PriceMemory = {
  /** When the app last asked, also when it got no answer. */
  readonly askedAt: number | null
  /** The last good file as it came, read again with the same care each time. */
  readonly file: string | null
}

export async function readPriceMemory(folder: string): Promise<PriceMemory> {
  try {
    const saved: unknown = JSON.parse(await readFile(join(folder, FILE), 'utf8'))
    const { askedAt, file } = (saved ?? {}) as Record<string, unknown>
    return {
      askedAt: typeof askedAt === 'number' ? askedAt : null,
      file: typeof file === 'string' ? file : null
    }
  } catch {
    return { askedAt: null, file: null }
  }
}

export async function savePriceMemory(folder: string, memory: PriceMemory): Promise<void> {
  const path = join(folder, FILE)
  await writeFile(`${path}.tmp`, JSON.stringify(memory))
  await rename(`${path}.tmp`, path)
}
