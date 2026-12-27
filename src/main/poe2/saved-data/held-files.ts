import { copyFile, mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

/** An antivirus or OneDrive may hold a file for a moment. */
const TRY_AGAIN_MS = [50, 200, 600, 1200]
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY'])

const codeOf = (error: unknown): string =>
  error instanceof Error && 'code' in error ? String(error.code) : ''

export const isHeld = (error: unknown): boolean => HELD.has(codeOf(error))
export const isMissing = (error: unknown): boolean => ['ENOENT', 'ENOTDIR'].includes(codeOf(error))
export const isDiskFull = (error: unknown): boolean => ['ENOSPC', 'EDQUOT'].includes(codeOf(error))

export async function whileHeld<T>(change: () => Promise<T>, waits = TRY_AGAIN_MS): Promise<T> {
  for (const ms of waits) {
    try {
      return await change()
    } catch (error) {
      if (!isHeld(error)) {
        throw error
      }
      await wait(ms)
    }
  }
  return change()
}

/** One held for a moment is not one that is missing: taken for that, the next write would go over it. */
export const readText = (file: string): Promise<string> => whileHeld(() => readFile(file, 'utf8'))

const LONG_HELD_MS = [...TRY_AGAIN_MS, ...Array.from({ length: 15 }, () => 2000)]
/** For what is read once, when the app opens, and written whole from then on. */
export const readTextPatiently = (file: string): Promise<string> =>
  whileHeld(() => readFile(file, 'utf8'), LONG_HELD_MS)

export const putInPlace = (from: string, to: string): Promise<void> =>
  whileHeld(() => rename(from, to))

export const isThere = (file: string): Promise<boolean> =>
  stat(file).then(
    () => true,
    (error: unknown) => {
      if (isMissing(error)) {
        return false
      }
      throw error
    }
  )

async function settle(file: string): Promise<void> {
  const handle = await open(file, 'r+')
  try {
    await handle.sync()
  } finally {
    await handle.close()
  }
}

/** On the disk, and not only on its way there, once this is done. */
export async function copyWhole(from: string, to: string): Promise<void> {
  await mkdir(path.dirname(to), { recursive: true })
  await whileHeld(() => copyFile(from, to))
  await whileHeld(() => settle(to))
}

/** One rename is the whole change: a stop at any moment leaves the old one or the new one. */
export async function replaceWith(from: string, to: string): Promise<void> {
  const temporary = `${to}.tmp`
  await copyWhole(from, temporary)
  await whileHeld(() => rename(temporary, to))
}

const draftOf = (file: string): string => `${file}.tmp`

async function writeDraft(file: string, text: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  const handle = await whileHeld(() => open(draftOf(file), 'w'))
  try {
    await handle.writeFile(text, 'utf8')
    await handle.sync()
  } finally {
    await handle.close()
  }
}

export async function writeWhole(file: string, text: string): Promise<void> {
  await writeDraft(file, text)
  await whileHeld(() => rename(draftOf(file), file))
}

export type FileText = { readonly file: string; readonly text: string }

/** Files that say something of each other, all of them there already: every one is changed, in this
 *  order, or none is. A full disk is known before the first one changes. */
export async function writeTogether(files: readonly FileText[]): Promise<void> {
  const changed: FileText[] = []
  try {
    for (const { file, text } of files) {
      await writeDraft(file, text)
    }
    for (const { file } of files) {
      const was = await readText(file)
      await whileHeld(() => rename(draftOf(file), file))
      changed.unshift({ file, text: was })
    }
  } catch (error) {
    for (const { file } of files) {
      await rm(draftOf(file), { force: true }).catch(() => undefined)
    }
    for (const { file, text } of changed) {
      await writeWhole(file, text)
    }
    throw error
  }
}
