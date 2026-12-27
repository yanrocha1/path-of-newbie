import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { profileStateDatabaseBackupsAsync } from '../../persistence/profile-state/backup/profile-state-backup-path'
import { isFileWhole } from './file-checks'
import { copyWhole, isMissing, isThere, whileHeld } from './held-files'
import { SAFE_FOLDER } from './safe-state'
import { at, savedFiles, SIDES } from './saved-files'

const MOST_COPIES = 3
/** Only what the app itself made has such a name, and only that is ever removed. */
const COPY = /^(\d{8}-\d{6}-\d{3})-from-[0-9a-z.-]+$/
const HALF = '.half'
const AT_ONCE = 8

export const copiesFolder = (folder: string): string => path.join(folder, SAFE_FOLDER, 'copies')

const stamp = (now: Date): string => {
  const [day, time = ''] = now.toISOString().replaceAll('-', '').split('T')
  return `${day}-${time.slice(0, 8).replaceAll(':', '')}-${time.slice(9, 12)}`
}

/** When it was made, out of its name. */
export function copyTime(name: string): string | null {
  const [, y, m, d, h, min, s] = /^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(name) ?? []
  return y ? `${y}-${m}-${d}T${h}:${min}:${s}Z` : null
}

async function names(folder: string): Promise<string[]> {
  try {
    const found = await readdir(copiesFolder(folder), { withFileTypes: true })
    return found.filter((entry) => entry.isDirectory()).map(({ name }) => name)
  } catch (error) {
    if (isMissing(error)) {
      return []
    }
    throw error
  }
}

/** Newest first. One the app stopped in the middle of is none. */
export const listCopies = async (folder: string): Promise<string[]> =>
  (await names(folder))
    .filter((name) => COPY.test(name))
    .toSorted()
    .toReversed()

/** First by its name, so that one half gone is never taken for a whole one. Held by another program, it
 *  stays for the next opening: that is no reason to keep the person out. */
async function remove(folder: string, name: string): Promise<void> {
  const whole = path.join(copiesFolder(folder), name)
  const half = name.endsWith(HALF) ? whole : `${whole}${HALF}`
  try {
    if (half !== whole) {
      await rename(whole, half)
    }
    await rm(half, { recursive: true, force: true, maxRetries: 5 })
  } catch (error) {
    console.error('[poe2] an old copy of the saved data was not removed', error)
  }
}

/** Left by a stop in the middle. */
export async function dropHalves(folder: string): Promise<void> {
  for (const name of await names(folder)) {
    if (name.endsWith(HALF) && COPY.test(name.slice(0, -HALF.length))) {
      await remove(folder, name)
    }
  }
}

/** It has its name only once every file is in it. Null with nothing to copy. */
export async function makeCopy(
  folder: string,
  from: string | null,
  now = new Date()
): Promise<string | null> {
  const files = await savedFiles(folder)
  if (files.length === 0) {
    return null
  }
  const version = (from ?? 'before').toLowerCase().replace(/[^0-9a-z.-]/g, '')
  const name = `${stamp(now)}-from-${version || 'before'}`
  const half = path.join(copiesFolder(folder), `${name}${HALF}`)
  try {
    await mkdir(half, { recursive: true })
    const left = [...files]
    const copyNext = async (): Promise<void> => {
      for (let file = left.pop(); file !== undefined; file = left.pop()) {
        await copyWhole(at(folder, file), at(half, file))
      }
    }
    const turns = await Promise.allSettled(Array.from({ length: AT_ONCE }, copyNext))
    for (const turn of turns) {
      if (turn.status === 'rejected') {
        throw turn.reason
      }
    }
    await whileHeld(() => rename(half, path.join(copiesFolder(folder), name)))
  } catch (error) {
    // A full disk gets its room back.
    await rm(half, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
  return name
}

/** The newest copy where this file is whole. */
export async function copyWith(folder: string, file: string): Promise<string | null> {
  for (const name of await listCopies(folder)) {
    const copied = at(path.join(copiesFolder(folder), name), file)
    if ((await isThere(copied)) && (await isFileWhole(path.basename(file), copied))) {
      return name
    }
  }
  return null
}

/** The older ones go only once the new one is whole, and never one of `needed`, nor the newest one where
 *  any of `files` is whole: openings that end too early each make a copy, of what may be damaged by now. */
export async function dropOldCopies(
  folder: string,
  needed: ReadonlySet<string>,
  files: readonly string[]
): Promise<void> {
  const older = (await listCopies(folder)).slice(MOST_COPIES)
  if (older.length === 0) {
    return
  }
  const whole = new Set<string | null>()
  try {
    for (const file of files) {
      whole.add(await copyWith(folder, file))
    }
  } catch (error) {
    console.error('[poe2] the copies could not be looked into, so none was removed', error)
    return
  }
  for (const name of older) {
    if (!needed.has(name) && !whole.has(name)) {
      await remove(folder, name)
    }
  }
}

/** The accounts as they last were: Orca makes backups of its own as it runs, and one of them may be
 *  older than the copy, from before an account was there. */
export async function newestAccounts(
  folder: string,
  file: string,
  copy: string | null
): Promise<string | null> {
  const copiedAt = copy === null ? 0 : Date.parse(copyTime(copy) ?? '') || 0
  for (const backup of await profileStateDatabaseBackupsAsync(at(folder, file))) {
    if (backup.createdAtMs <= copiedAt) {
      break
    }
    if (await isFileWhole(path.basename(backup.path), backup.path)) {
      return backup.path
    }
  }
  return copy === null ? null : at(path.join(copiesFolder(folder), copy), file)
}

/** A database and what it had not put in its file yet go together. */
export const withSides = (file: string): string[] =>
  file.endsWith('.db') ? [file, ...SIDES.map((side) => `${file}${side}`)] : [file]
