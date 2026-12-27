import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readLastValues, type LastValue } from '../../../shared/poe2/copied-item'
import { putInPlace, readText } from '../saved-data/held-files'

const FILE = 'poe2-last-values.json'

/** Missing, damaged or locked, it is an empty list: the app opens without it. */
export async function readSavedValues(folder: string): Promise<readonly LastValue[]> {
  try {
    return readLastValues(JSON.parse(await readText(join(folder, FILE))))
  } catch {
    return []
  }
}

export async function saveLastValues(folder: string, values: readonly LastValue[]): Promise<void> {
  const path = join(folder, FILE)
  await writeFile(`${path}.tmp`, JSON.stringify({ version: 1, values }))
  await putInPlace(`${path}.tmp`, path)
}

export async function eraseLastValues(folder: string): Promise<void> {
  const path = join(folder, FILE)
  await Promise.all([rm(path, { force: true }), rm(`${path}.tmp`, { force: true })])
}
