import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDrawnNumber } from '../../../shared/poe2/count/ping'

/** Left out of the app's own copies (saved-data/saved-files.ts): a number that was erased stays erased. */
export const POE2_COUNT_FILE = 'poe2-count.json'

export type CountMemory = {
  readonly on: boolean
  /** `shown`: the notice was on the screen. `closed`: the person answered it. */
  readonly told: 'no' | 'shown' | 'closed'
  /** Drawn when the first one leaves, and null again when the person turns it off. */
  readonly id: string | null
}

export const NEW_COUNT: CountMemory = { on: true, told: 'no', id: null }

export async function readCountMemory(folder: string): Promise<CountMemory> {
  try {
    const saved: unknown = JSON.parse(await readFile(join(folder, POE2_COUNT_FILE), 'utf8'))
    const { on, told, id } = Object(saved)
    return {
      on: on === true,
      told: told === 'shown' || told === 'closed' ? told : 'no',
      id: on === true && isDrawnNumber(id) ? id : null
    }
  } catch (error) {
    if (Object(error).code === 'ENOENT') {
      return NEW_COUNT
    }
    // Damaged or closed: the person may have turned it off, so nothing leaves.
    return { on: false, told: 'closed', id: null }
  }
}

export async function saveCountMemory(folder: string, memory: CountMemory): Promise<void> {
  const path = join(folder, POE2_COUNT_FILE)
  await writeFile(`${path}.tmp`, JSON.stringify(memory))
  await rename(`${path}.tmp`, path)
}
