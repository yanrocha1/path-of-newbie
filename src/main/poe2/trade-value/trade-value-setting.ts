import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { putInPlace, readText } from '../saved-data/held-files'

const FILE = 'poe2-trade-site.json'

/** What the person chose; null when they never did. Off when the file cannot be read. */
export async function readAsksSite(folder: string): Promise<boolean | null> {
  try {
    const saved: unknown = JSON.parse(await readText(join(folder, FILE)))
    return (saved as { on?: unknown } | null)?.on === true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : false
  }
}

export async function saveAsksSite(folder: string, on: boolean): Promise<void> {
  const path = join(folder, FILE)
  await writeFile(`${path}.tmp`, JSON.stringify({ on }))
  await putInPlace(`${path}.tmp`, path)
}
