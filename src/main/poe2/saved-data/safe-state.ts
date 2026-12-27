import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { isMissing, whileHeld, writeWhole } from './held-files'

/** In the app's data, apart from what it guards. */
export const SAFE_FOLDER = 'poe2-safe'
const FILE = 'state.json'

/** A file that did not open, and where it was put. */
export type Aside = {
  readonly file: string
  /** Inside the safe folder. */
  readonly kept: string
  /** Written by a newer version of the app: that one can read it. */
  readonly isNewer: boolean
  readonly isBack: boolean
  /** The copy that has it whole, or null. Of a newer one, only the newer version may go back to it. */
  readonly copy: string | null
  /** The person already heard of it. */
  readonly isSeen: boolean
}

export type SafeState = {
  /** The version that last opened what is saved; null before this existed. */
  readonly version: string | null
  readonly aside: readonly Aside[]
  /** The person asked for these to go back: done by the next opening, before anything reads them. */
  readonly goBack: readonly { readonly file: string; readonly copy: string }[]
}

export const FIRST: SafeState = { version: null, aside: [], goBack: [] }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const isText = (value: unknown): value is string => typeof value === 'string'
/** Every path in it was written by the app; one that leaves the folder was not. */
const isInner = (value: unknown): value is string =>
  isText(value) &&
  value !== '' &&
  !path.isAbsolute(value) &&
  !/[\\:]/.test(value) &&
  !value.split('/').includes('..')

function readAside(raw: unknown): Aside[] {
  return isRecord(raw) && isInner(raw.file) && isInner(raw.kept)
    ? [
        {
          file: raw.file,
          kept: raw.kept,
          isNewer: raw.isNewer === true,
          isBack: raw.isBack === true,
          copy: isInner(raw.copy) ? raw.copy : null,
          isSeen: raw.isSeen === true
        }
      ]
    : []
}

/** Throws while it is there and cannot be read. */
export async function readSafeState(folder: string): Promise<SafeState> {
  const file = path.join(folder, SAFE_FOLDER, FILE)
  let text: string
  try {
    text = await whileHeld(() => readFile(file, 'utf8'))
  } catch (error) {
    if (isMissing(error)) {
      return FIRST
    }
    // Held by another program: beginning anew would forget what was put aside, and that it was newer.
    throw error
  }
  try {
    const raw: unknown = JSON.parse(text)
    if (!isRecord(raw)) {
      return FIRST
    }
    return {
      version: isText(raw.version) ? raw.version : null,
      aside: Array.isArray(raw.aside) ? raw.aside.flatMap(readAside) : [],
      goBack: Array.isArray(raw.goBack)
        ? raw.goBack.flatMap((one: unknown) =>
            isRecord(one) && isInner(one.file) && isInner(one.copy)
              ? [{ file: one.file, copy: one.copy }]
              : []
          )
        : []
    }
  } catch {
    return FIRST
  }
}

export const saveSafeState = (folder: string, state: SafeState): Promise<void> =>
  writeWhole(path.join(folder, SAFE_FOLDER, FILE), JSON.stringify(state, null, 2))
