import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { putInPlace, readText } from '../saved-data/held-files'

const FILE = 'poe2-copied-item.json'

export type CopiedItemSaved = {
  /** What the person chose; null when they never did. Off when the file cannot be read. */
  readonly on: boolean | null
  /** They already copied an item twice to say that they wear it. */
  readonly knowsGesture?: boolean
}

export async function readCopiedItemSaved(folder: string): Promise<Required<CopiedItemSaved>> {
  try {
    const saved: unknown = JSON.parse(await readText(join(folder, FILE)))
    const { on, knowsGesture } = (saved ?? {}) as { on?: unknown; knowsGesture?: unknown }
    return {
      on: on === undefined && knowsGesture === true ? null : on === true,
      knowsGesture: knowsGesture === true
    }
  } catch (error) {
    const isNew = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { on: isNew ? null : false, knowsGesture: false }
  }
}

export async function saveCopiedItem(
  folder: string,
  { on, knowsGesture }: CopiedItemSaved
): Promise<void> {
  const path = join(folder, FILE)
  await writeFile(
    `${path}.tmp`,
    JSON.stringify({ ...(on !== null && { on }), ...(knowsGesture && { knowsGesture }) })
  )
  await putInPlace(`${path}.tmp`, path)
}
