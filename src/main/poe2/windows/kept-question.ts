import { app } from 'electron'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readDraft, readId, readPlace } from '../../../shared/poe2/windows/question'
import type { KeptQuestion } from './question-desk'

/** Only the words not sent yet, in a file of their own that goes away with them. */
const file = (): string => join(app.getPath('userData'), 'poe2-window-question.json')

export async function readKeptQuestion(): Promise<KeptQuestion | null> {
  try {
    const raw = JSON.parse(await readFile(file(), 'utf8')) as Record<string, unknown>
    const text = readDraft(raw.text)
    return text
      ? { id: readId(raw.id), text, asked: raw.asked === true, from: readPlace(raw.from) }
      : null
  } catch {
    // Nothing was left, or it cannot be read: the field starts empty.
    return null
  }
}

let next: KeptQuestion | null = null
let writing: Promise<boolean> | null = null

async function write(): Promise<boolean> {
  // While one is written the next ones wait together: only the last matters.
  let written: KeptQuestion | null | undefined
  try {
    while (written !== next) {
      written = next
      if (written) {
        await writeFile(`${file()}.tmp`, JSON.stringify(written))
        await rename(`${file()}.tmp`, file())
      } else {
        await rm(`${file()}.tmp`, { force: true })
        await rm(file(), { force: true })
      }
    }
    return true
  } catch (error) {
    console.error('[poe2] the unsent question was not saved', error)
    return false
  } finally {
    writing = null
  }
}

/** True once the disk says the same. */
export function keepQuestion(question: KeptQuestion | null): Promise<boolean> {
  next = question
  writing ??= write()
  return writing
}
