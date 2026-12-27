import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isMissing, readText, whileHeld, writeWhole } from '../saved-data/held-files'
import type { GottenVersion } from './site'
import { isUseId } from '../../../shared/poe2/use-build'
import { versionIn } from './versions'
import { PLACES } from './whole-filter'

/** The versions of NeverSink's filter the person took. They are copies of what is on the internet. */
export const NEVER_SINK_FOLDER = 'poe2-neversink'
/** Which version is in use, and when the app last asked. */
export const NEVER_SINK_FILE = 'poe2-neversink.json'
/** Within a version: what is in it, written last. */
const INDEX = 'index.json'
/** The app's own file as it was before the last change of version. */
const BEFORE = 'before.txt'

/** What was under the app's filter: a filter of the person's, or a version kept here. */
export type Under = {
  readonly base: string
  readonly version: string | null
  readonly label: string
}
/** The last change, when the AI made it at once: what its Undo goes back to. */
export type SinkByAi = {
  readonly id: string
  readonly isUndone: boolean
  /** What was under the app's filter before it, and right after. */
  readonly was: Under
  readonly now: Under
  /** The file it made in the game's folder, and the digest of what it wrote there. */
  readonly made: { readonly file: string; readonly digest: string } | null
}

/** `id`: of the AI's change, done at once. `undoes`: the one it takes back. */
export type Switching = {
  readonly isBack: boolean
  readonly id?: string | null
  readonly made?: SinkByAi['made']
  readonly undoes?: SinkByAi
}
export type NeverSinkMemory = {
  readonly askedAt: number | null
  /** The last one the project told of. */
  readonly newest: string | null
  /** The one whose notice the person answered. */
  readonly told: string | null
  /** The one kept here that the levels of the app stand for. */
  readonly version: string | null
  readonly before: Under | null
  readonly byAi: SinkByAi | null
}
export const NEW_MEMORY: NeverSinkMemory = {
  askedAt: null,
  newest: null,
  told: null,
  version: null,
  before: null,
  byAi: null
}

export type Level = { readonly place: number; readonly name: string }
type Index = {
  readonly licence: string | null
  readonly levels: readonly (Level & { readonly sum: string })[]
}

const sumOf = (text: string): string => createHash('sha256').update(text).digest('hex')
const fieldsOf = (raw: unknown): Record<string, unknown> =>
  typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
const version = (raw: unknown): string | null => (typeof raw === 'string' ? versionIn(raw) : null)

function underIn(raw: unknown): Under | null {
  const { base, version: of, label } = fieldsOf(raw)
  return typeof base === 'string' && typeof label === 'string'
    ? { base, label, version: version(of) }
    : null
}

function byAiIn(raw: unknown): SinkByAi | null {
  const { id, isUndone, was, now, made } = fieldsOf(raw)
  const [before, after, { file, digest }] = [underIn(was), underIn(now), fieldsOf(made)]
  return isUseId(id) && before && after
    ? {
        id,
        isUndone: isUndone === true,
        was: before,
        now: after,
        made: typeof file === 'string' && typeof digest === 'string' ? { file, digest } : null
      }
    : null
}

export function neverSinkShelf(root: string) {
  const file = path.join(root, NEVER_SINK_FILE)
  const folder = path.join(root, NEVER_SINK_FOLDER)
  const before = path.join(folder, BEFORE)
  const filterAt = (of: string, place: number): string => path.join(folder, of, `${place}.filter`)

  async function index(of: string): Promise<Index | null> {
    try {
      const { licence, levels } = fieldsOf(JSON.parse(await readText(path.join(folder, of, INDEX))))
      const read = (Array.isArray(levels) ? levels : []).flatMap((raw: unknown) => {
        const { place, name, sum } = fieldsOf(raw)
        return typeof place === 'number' && typeof name === 'string' && typeof sum === 'string'
          ? [{ place, name, sum }]
          : []
      })
      return read.length === PLACES.length
        ? { levels: read, licence: typeof licence === 'string' ? licence : null }
        : null
    } catch {
      return null
    }
  }

  return {
    async remember(): Promise<NeverSinkMemory> {
      try {
        const {
          askedAt,
          newest,
          told,
          version: of,
          before: was,
          byAi
        } = fieldsOf(JSON.parse(await readText(file)))
        return {
          askedAt: typeof askedAt === 'number' ? askedAt : null,
          newest: version(newest),
          told: version(told),
          version: version(of),
          before: underIn(was),
          byAi: byAiIn(byAi)
        }
      } catch {
        return NEW_MEMORY
      }
    },
    save: (memory: NeverSinkMemory): Promise<void> => writeWhole(file, JSON.stringify(memory)),
    index,
    /** One of the levels, as it came. Null when it is not there, or something changed it since. */
    async read(of: string, place: number): Promise<string | null> {
      const sum = (await index(of))?.levels.find((one) => one.place === place)?.sum
      const text = sum ? await readText(filterAt(of, place)).catch(() => null) : null
      return text !== null && sumOf(text) === sum ? text : null
    },
    /** All or nothing: the version only has its name once everything of it is on the disk. */
    async keep({ version: of, filters, licence }: GottenVersion): Promise<void> {
      const draft = path.join(folder, `.${randomUUID()}`)
      try {
        await mkdir(draft, { recursive: true })
        for (const { place, text } of filters) {
          await writeFile(path.join(draft, `${place}.filter`), text, 'utf8')
        }
        const levels = filters.map(({ place, name, text }) => ({ place, name, sum: sumOf(text) }))
        await writeWhole(path.join(draft, INDEX), JSON.stringify({ licence, levels }))
        // One that was there and is not whole any more.
        await whileHeld(() => rm(path.join(folder, of), { recursive: true, force: true }))
        await whileHeld(() => rename(draft, path.join(folder, of)))
      } finally {
        await rm(draft, { recursive: true, force: true }).catch(() => undefined)
      }
    },
    /** Only of what the app put here. What is held now goes another time. */
    async tidy(staying: readonly (string | null)[]): Promise<void> {
      const there = await readdir(folder).catch((error: unknown) => {
        if (isMissing(error)) {
          return []
        }
        throw error
      })
      for (const name of there) {
        if (name !== BEFORE && !staying.includes(name)) {
          await rm(path.join(folder, name), { recursive: true, force: true }).catch(() => undefined)
        }
      }
    },
    keepBefore: (text: string): Promise<void> => writeWhole(before, text),
    readBefore: (): Promise<string | null> => readText(before).catch(() => null),
    dropBefore: (): Promise<void> => rm(before, { force: true })
  }
}
export type NeverSinkShelf = ReturnType<typeof neverSinkShelf>
