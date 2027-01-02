import { readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { isDocumentId, type KeptDocument } from '../../../shared/poe2/documents'
import { isMissing, readText, whileHeld, writeWhole } from '../saved-data/held-files'
import { eraseFromCopies } from '../saved-data/erase-from-copies'
import { picturesIn } from './keep-pictures'
import { DOCUMENTS_FOLDER } from './documents-folder'

/** One the person took out keeps only its id, so that no answer still on its way brings it back. */
export type GoneDocument = {
  readonly id: string
  readonly gone: true
  readonly madeAt: string
  /** Tells whether another has the same title, without keeping it. */
  readonly was: string
}
export type ShelfDocument = KeptDocument & {
  /** The conversation that last wrote in it. */
  readonly chat: string
  /** Out of sight for a moment, until the time to undo is over. */
  readonly leaving?: true
  /** How it was before the last request that changed it, for the way back. */
  readonly before?: BeforeChange
}
export type BeforeChange = {
  /** Null: there was no page. */
  readonly text: string | null
  /** The writings since, as the conversation knows them. */
  readonly stamps: readonly string[]
}
export type Shelved = ShelfDocument | GoneDocument

export const isGone = (one: Shelved): one is GoneDocument => 'gone' in one

const STATES = ['making', 'ready', 'failed'] as const

function beforeIn(raw: unknown): BeforeChange | undefined {
  const { text, stamps }: { text?: unknown; stamps?: unknown } = Object(raw)
  return (typeof text === 'string' || text === null) && Array.isArray(stamps)
    ? { text, stamps: stamps.filter((each) => typeof each === 'string') }
    : undefined
}

/** What this version knows of a file; what a later one added to it goes along untouched. */
function shelvedIn(raw: unknown, id: string): Shelved | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }
  const one: Partial<Record<string, unknown>> = { ...raw }
  if (one.id !== id || typeof one.madeAt !== 'string' || Number.isNaN(Date.parse(one.madeAt))) {
    return null
  }
  const { madeAt, text, chat } = one
  if (one.gone === true) {
    return { id, gone: true, madeAt, was: typeof one.was === 'string' ? one.was : '' }
  }
  const state = STATES.find((known) => known === one.state)
  return typeof text === 'string' && state
    ? {
        ...one,
        id,
        text,
        state,
        madeAt,
        chat: typeof chat === 'string' ? chat : '',
        leaving: one.leaving === true ? true : undefined,
        before: beforeIn(one.before),
        pictures: picturesIn(one.pictures)
      }
    : null
}

/** One file for each page, in the app's own folder. */
export function documentsShelf(folder: () => string) {
  const place = (id: string): string => path.join(folder(), DOCUMENTS_FOLDER, `${id}.json`)

  return {
    /** One that does not open stays where it is, and the others open without it. */
    all: async (): Promise<readonly Shelved[]> => {
      let names: string[]
      try {
        names = await whileHeld(() => readdir(path.join(folder(), DOCUMENTS_FOLDER)))
      } catch (error) {
        if (isMissing(error)) {
          return []
        }
        throw error
      }
      const found = await Promise.all(
        names.map(async (name) => {
          const id = name.endsWith('.json') ? name.slice(0, -'.json'.length) : ''
          if (!isDocumentId(id)) {
            return null
          }
          try {
            const one = shelvedIn(JSON.parse(await readText(place(id))), id)
            if (one) {
              return one
            }
          } catch {
            // Said below, as one that opens with something else in it.
          }
          console.error('[poe2] a document did not open', id)
          return null
        })
      )
      return found.filter((one) => one !== null)
    },
    put: (one: Shelved): Promise<void> =>
      writeWhole(place(one.id), JSON.stringify({ version: 1, ...one })),
    /** What was in it leaves the copies too. */
    eraseCopies: (id: string): Promise<void> =>
      eraseFromCopies(folder(), [`${DOCUMENTS_FOLDER}/${id}.json`]),
    drop: (id: string): Promise<void> => rm(place(id), { force: true }),
    /** The copies are emptied by `forgetInCopies`, with all else. */
    forget: (): Promise<void> =>
      rm(path.join(folder(), DOCUMENTS_FOLDER), {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100
      })
  }
}
export type DocumentsShelf = ReturnType<typeof documentsShelf>
