import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { dropStorageCopy, keepStorageCopy, readStorageCopy } from './storage-copy'

/** Names the copy whose entries were put back. It reaches the disk together with them, seconds after
 *  they are written: only an opening of the app that finds it there knows that they did. */
const PUT_BACK_KEY = 'poe2.storage-put-back.v1'
/** The same, in what only this opening has: it outlives a reload and never the app. */
const PUT_BACK_NOW_KEY = 'poe2.storage-put-back-now.v1'
const NOTICE_MS = 1000
const LOOK_AGAIN_MS = 20

type Entries = readonly (readonly [string, string])[]

const isMissing = ([key]: readonly [string, string]): boolean => localStorage.getItem(key) === null

function currentEntries(): [string, string][] {
  return Object.entries({ ...localStorage }).filter(([key]) => key !== PUT_BACK_KEY)
}

function putMissing(entries: Entries): void {
  for (const [key, value] of entries.filter(isMissing)) {
    localStorage.setItem(key, value)
  }
}

/** Last, after the entries: what is on the disk with it has them too. */
function notePutBack(id: string): void {
  sessionStorage.setItem(PUT_BACK_NOW_KEY, id)
  localStorage.setItem(PUT_BACK_KEY, id)
}

/** Main answers before this window sees that its storage was emptied: until then nothing is missing,
 *  and what is put back would be lost with the rest. */
async function untilEmptied(entries: Entries): Promise<void> {
  const last = Date.now() + NOTICE_MS
  while (entries.length > 0 && !entries.some(isMissing) && Date.now() < last) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS))
  }
}

async function lookForCopy(): Promise<boolean> {
  const copy = await readStorageCopy()
  if (!copy) {
    return false
  }
  if (localStorage.getItem(PUT_BACK_KEY) === copy.id) {
    // Put back in this opening, it may not be on the disk yet: the copy waits for the next one.
    if (sessionStorage.getItem(PUT_BACK_NOW_KEY) !== copy.id) {
      await dropStorageCopy()
      localStorage.removeItem(PUT_BACK_KEY)
    }
    return false
  }
  // Over what this start wrote in the empty storage.
  for (const [key, value] of copy.entries) {
    localStorage.setItem(key, value)
  }
  notePutBack(copy.id)
  location.reload()
  return true
}

let looked: Promise<boolean> | undefined

function lookOnce(): Promise<boolean> {
  looked ??= lookForCopy().catch((error: unknown) => {
    looked = undefined
    throw error
  })
  return looked
}

/** When the app was closed before what main emptied was on the disk again: the answers to the cards
 *  and the campaign are only there. True when it did, and the window opens anew to read them. */
export function bringStorageBack(): Promise<boolean> {
  return lookOnce().catch((error: unknown) => {
    console.error('[poe2] what was in the storage was not looked for', error)
    return false
  })
}

let keeping: Promise<unknown> = Promise.resolve()

/** For who looks there for something it must not take as missing: waits while main has it emptied,
 *  and fails when nobody can tell whether a copy waits. False when the window is opening anew. */
export async function isStorageWhole(): Promise<boolean> {
  const isOpeningAnew = await lookOnce()
  await keeping
  return !isOpeningAnew
}

/** A copy that still waits has what was there when it was made. After something was forgotten, it
 *  only has what is left. */
export async function forgetInStorageCopy(): Promise<void> {
  const copy = (await lookOnce()) ? null : await readStorageCopy()
  if (copy) {
    await keepStorageCopy({ id: copy.id, entries: currentEntries() })
  }
}

/** Main empties the window's storage so that its files lose the old words. The rest of what was in
 *  it, such as the answers to the cards, comes back, also when the app closes in the middle; anything
 *  written meanwhile is newer and stays. Without its copy on the disk, nothing is emptied. */
export function withStorageKept(empty: () => Promise<boolean>): Promise<boolean> {
  const kept = emptyAndPutBack(empty)
  keeping = kept.catch(() => undefined)
  return kept
}

async function emptyAndPutBack(empty: () => Promise<boolean>): Promise<boolean> {
  // One nobody could read may be the only place with them: it is not written over.
  if (await lookOnce()) {
    // The window is opening anew, and asks again then.
    return false
  }
  const entries = currentEntries()
  const id = createNonSecureContextUuid()
  // Until this one is on the disk, the note of the one before stays: it is not put back over them.
  await keepStorageCopy({ id, entries })
  let isEmptied = false
  try {
    isEmptied = await empty()
    return isEmptied
  } finally {
    await untilEmptied(isEmptied ? entries : [])
    putMissing(entries)
    notePutBack(id)
  }
}
