import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { putInPlace, readText } from '../saved-data/held-files'

const FILE = 'poe2-trade-site.json'

export type AsksSite = {
  /** What the person chose, and on for who never did. */
  readonly on: boolean
  /** Whether the notice was in sight, and then answered. Until it is seen nothing is asked. */
  readonly told: 'no' | 'shown' | 'closed'
}
const NEW: AsksSite = { on: true, told: 'no' }

/** Off when the file cannot be read. One kept before there was a notice says nothing of it. */
export async function readAsksSite(folder: string): Promise<AsksSite> {
  try {
    const saved = JSON.parse(await readText(join(folder, FILE))) as Partial<AsksSite> | null
    const told = saved?.told
    return { on: saved?.on === true, told: told === 'shown' || told === 'closed' ? told : 'no' }
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? NEW : { ...NEW, on: false }
  }
}

export async function saveAsksSite(folder: string, { on, told }: AsksSite): Promise<void> {
  const path = join(folder, FILE)
  await writeFile(`${path}.tmp`, JSON.stringify({ on, told }))
  await putInPlace(`${path}.tmp`, path)
}
