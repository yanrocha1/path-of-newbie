import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import {
  LONGEST_PATH_NAME,
  pathNumbersIn,
  type PathNumbers,
  type PathSince
} from '../../../shared/poe2/paths'
import { readText, writeWhole } from '../saved-data/held-files'

// The files of the paths of one build, inside the folder of that build.

/** Each path has a folder in it, with the same files a build has. */
export const PATHS_FOLDER = 'poe2-paths'
/** What the build's own files do not say of a path. */
export const PATH_FILE = 'poe2-path.json'
/** The original as it came, from the first swap on: before it, the build's own place has it. */
export const PRISTINE = 'original'

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const isPathFolder = (name: string): boolean => name === PRISTINE || ID.test(name)

/** `place`: empty for the build's own files, which are the original until a swap is accepted. */
export const folderOfPath = (buildFolder: string, place: string): string =>
  place === '' ? buildFolder : path.join(buildFolder, PATHS_FOLDER, place)

export type PathNote = {
  readonly name: string
  readonly kind: 'swaps' | 'path'
  /** False while it is only an offer of the conversation. */
  readonly kept: boolean
  readonly at: string
  readonly since: PathSince | null
  /** The text of the original it was measured against, by its fingerprint. */
  readonly over: string
  readonly before: PathNumbers | null
  readonly after: PathNumbers | null
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object(value) : {}
const text = (value: unknown, longest: number): string =>
  typeof value === 'string' ? value.slice(0, longest) : ''
const whole = (value: unknown): number | null => (Number.isInteger(value) ? Number(value) : null)

export const pathName = (value: unknown): string =>
  text(value, 400)
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, LONGEST_PATH_NAME)
    .trim()

function sinceIn(value: unknown): PathSince | null {
  const { key, level, until, final, title } = record(value)
  return typeof key === 'string' && key
    ? {
        key: key.slice(0, 40),
        level: whole(level),
        until: whole(until),
        final: final === true,
        title: text(title, 200)
      }
    : null
}

/** One that is damaged still has its build: it only loses what was said of it. */
export async function readNote(folder: string): Promise<PathNote> {
  let from: Record<string, unknown> = {}
  try {
    from = record(JSON.parse(await readText(path.join(folder, PATH_FILE))))
  } catch {
    // The path itself is in another file.
  }
  const made = await stat(folder).then(
    ({ mtime }) => mtime.toISOString(),
    () => new Date(0).toISOString()
  )
  const at = text(from.at, 40)
  return {
    name: pathName(from.name),
    kind: from.kind === 'swaps' ? 'swaps' : 'path',
    kept: from.kept !== false,
    at: Number.isNaN(Date.parse(at)) ? made : at,
    since: sinceIn(from.since),
    over: text(from.over, 128),
    before: pathNumbersIn(from.before),
    after: pathNumbersIn(from.after)
  }
}

export async function saveNote(folder: string, note: PathNote): Promise<void> {
  await mkdir(folder, { recursive: true })
  await writeWhole(path.join(folder, PATH_FILE), JSON.stringify({ version: 1, ...note }))
}

/** The folders there are, whether or not what is in them opens. */
export async function placesIn(buildFolder: string): Promise<readonly string[]> {
  const names = await readdir(path.join(buildFolder, PATHS_FOLDER)).catch(() => [])
  return names.filter(isPathFolder)
}

export const removePath = (buildFolder: string, place: string): Promise<void> =>
  rm(folderOfPath(buildFolder, place), { recursive: true, force: true, maxRetries: 5 })

/** With each file a path has of its own. */
export async function copyFiles(from: string, to: string, names: readonly string[]): Promise<void> {
  await mkdir(to, { recursive: true })
  for (const name of names) {
    await cp(path.join(from, name), path.join(to, name)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') {
        throw error
      }
    })
  }
}
