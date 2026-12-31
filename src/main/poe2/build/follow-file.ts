import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { NotFollowed } from '../../../shared/poe2/followed-build'
import { putInPlace, readText } from '../saved-data/held-files'
import { isUndoneSwap, type UndoneSwap } from './same-build'

export const POE2_FOLLOW_FILE = 'poe2-build-follow.json'

/** The one file being followed. Its place is kept on this PC and never leaves the main process. */
export type FollowedFile = {
  readonly place: string
  /** When the build that came from it was imported: any other build is not of this file. */
  readonly of: string
  /** The content the build on the screen came from. */
  readonly seen: string
  /** The content the person did not want. */
  readonly refused: string | null
  /** The swaps it was refused for: with one of them undone, the file is offered again. */
  readonly refusedFor: readonly string[]
  /** The content of the build here without any accepted swap. When it is another one and no swap is
   *  known, their list was lost. */
  readonly base: string
  /** Swaps undone here, which the file may still bring back. */
  readonly undone: readonly UndoneSwap[]
  readonly readAt: string
}

/** `byHand`: the person brought the file again, so this build stays as it is. */
export type RestedFile = FollowedFile & { readonly byHand: boolean }

/** `of`: as in the followed file. */
export type LeftFile = { readonly of: string; readonly why: NotFollowed }
export type KeptFollow = {
  readonly on: boolean
  readonly followed: FollowedFile | null
  readonly left: LeftFile | null
  /** What it followed until another build came in that file. */
  readonly rested: RestedFile | null
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

function followedFile(raw: unknown): FollowedFile | null {
  const saved: Partial<Record<keyof FollowedFile, unknown>> =
    raw && typeof raw === 'object' ? raw : {}
  const { place, of, seen, refused, readAt, refusedFor, base, undone } = saved
  return isText(place) && isText(of) && isText(seen) && isText(readAt)
    ? {
        place,
        of,
        seen,
        refused: isText(refused) ? refused : null,
        refusedFor: Array.isArray(refusedFor) ? refusedFor.filter(isText) : [],
        base: isText(base) ? base : seen,
        undone: Array.isArray(undone) ? undone.filter(isUndoneSwap) : [],
        readAt
      }
    : null
}

function restedFile(raw: unknown): RestedFile | null {
  const file = followedFile(raw)
  return file && { ...file, byHand: (raw as Partial<RestedFile>).byHand === true }
}

function leftFile(raw: unknown): LeftFile | null {
  const { of, why }: Partial<Record<keyof LeftFile, unknown>> =
    raw && typeof raw === 'object' ? raw : {}
  return isText(of) && (why === 'place' || why === 'dropped' || why === 'planner')
    ? { of, why }
    : null
}

/** On until the person turns it off. */
export async function readFollow(folder: string): Promise<KeptFollow> {
  try {
    const saved: unknown = JSON.parse(await readText(path.join(folder, POE2_FOLLOW_FILE)))
    const { on, followed, left, rested }: Partial<Record<keyof KeptFollow, unknown>> =
      saved && typeof saved === 'object' ? saved : {}
    return {
      on: on !== false,
      followed: followedFile(followed),
      left: leftFile(left),
      rested: restedFile(rested)
    }
  } catch {
    return { on: true, followed: null, left: null, rested: null }
  }
}

let writing: Promise<void> = Promise.resolve()

/** One at a time: the following and the list of builds both write here, and at once one would take
 *  the other's half-written copy away, or put back what it had just changed. */
function inTurn(write: () => Promise<void>): Promise<void> {
  const turn = writing.then(write)
  writing = turn.catch(() => undefined)
  return turn
}

async function write(folder: string, kept: KeptFollow): Promise<void> {
  const file = path.join(folder, POE2_FOLLOW_FILE)
  await writeFile(`${file}.tmp`, JSON.stringify(kept), 'utf8')
  await putInPlace(`${file}.tmp`, file)
}

/** Following nothing, it may still have the file it followed before. */
export const saveFollow = (folder: string, kept: Omit<KeptFollow, 'rested'>): Promise<void> =>
  inTurn(async () => {
    const rested = kept.followed || kept.left ? null : (await readFollow(folder)).rested
    await write(folder, { ...kept, rested })
  })

/** Whether files are followed at all is one choice for every build, kept where the first one is. */
export const saveChoice = (root: string, on: boolean): Promise<void> =>
  inTurn(async () => write(root, { ...(await readFollow(root)), on }))

/** The first build is gone: only that choice stays. */
export const forgetFollowed = (root: string): Promise<void> =>
  inTurn(async () => {
    const { on, followed, left, rested } = await readFollow(root)
    await (followed || left || rested
      ? write(root, { on, followed: null, left: null, rested: null })
      : rm(path.join(root, `${POE2_FOLLOW_FILE}.tmp`), { force: true }))
  })

export const warn = (error: unknown): void => {
  console.error('[poe2] the followed build file', error)
}

/** Changes what one build follows, with nothing written in between. */
export const changeFollow = (
  folder: string,
  change: (kept: KeptFollow) => KeptFollow
): Promise<void> =>
  inTurn(async () => {
    const kept = await readFollow(folder)
    const changed = change(kept)
    if (changed !== kept) {
      await write(folder, changed)
    }
  })
