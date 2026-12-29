import { rm } from 'node:fs/promises'
import path from 'node:path'
import {
  isVersionOf,
  type ClaudeRun,
  type ClaudeTold,
  type ClaudeVersions
} from '../../../shared/poe2/claude-versions'
import { readText, writeWhole } from '../saved-data/held-files'

const FILE = 'poe2-claude-versions.json'
const VERSION = 1
const MOST = 24
const MOST_CHATS = 60
const MARK = /^[\w-]{1,80}$/
const PROGRAM = /^[\w.+-]{1,40}$/

/** `whose` is the mark of `personMark`, which tells nobody whose account it is. */
type Kept = ClaudeTold & { readonly whose: string; readonly program: string }

type Raw = Record<string, unknown>
const isRecord = (raw: unknown): raw is Raw =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw)
const isTold = (raw: unknown): boolean =>
  isRecord(raw) && Object.entries(raw).every(([picked, model]) => isVersionOf(picked, model))
const isMark = (raw: unknown, shape: RegExp): boolean => typeof raw === 'string' && shape.test(raw)
const isKept = (raw: unknown): raw is Kept =>
  isRecord(raw) &&
  isMark(raw.whose, MARK) &&
  isMark(raw.program, PROGRAM) &&
  isTold(raw.usual) &&
  isTold(raw.fast)

/** Which version Claude said each name runs, by account and by version of its program. */
export function claudeVersionsBook(folder: string) {
  const file = path.join(folder, FILE)
  let kept: readonly Kept[] | null = null
  const chats = new Map<string, { whose: string; run: ClaudeRun }>()
  let work: Promise<unknown> = Promise.resolve()
  function next<T>(job: () => Promise<T>): Promise<T> {
    const mine = work.then(job)
    work = mine.catch(() => {})
    return mine
  }
  /** Missing or damaged, there are none: the next conversation tells them again. */
  async function read(): Promise<readonly Kept[]> {
    if (!kept) {
      try {
        const saved: unknown = JSON.parse(await readText(file))
        kept =
          isRecord(saved) && saved.version === VERSION && Array.isArray(saved.kept)
            ? saved.kept.filter(isKept)
            : []
      } catch {
        kept = []
      }
    }
    return kept
  }
  return {
    /** Of the program that spoke last on that account: another one may run other versions. */
    of: (whose: string): Promise<ClaudeVersions> =>
      next(async () => {
        const last = (await read()).find((one) => one.whose === whose)
        return {
          usual: last?.usual ?? {},
          fast: last?.fast ?? {},
          chats: Object.fromEntries(
            [...chats].flatMap(([id, chat]) => (chat.whose === whose ? [[id, chat.run]] : []))
          )
        }
      }),
    /** Whether anything changed. What Claude says now goes over what it said before. */
    keep: (whose: string, program: string, told: ClaudeTold): Promise<boolean> =>
      next(async () => {
        const all = await read()
        const isMine = (one: Kept): boolean => one.whose === whose && one.program === program
        const before = all.find(isMine)
        const mine: Kept = {
          whose,
          program,
          usual: { ...before?.usual, ...told.usual },
          fast: { ...before?.fast, ...told.fast }
        }
        const isLast = all.find((one) => one.whose === whose) === before
        if (!isKept(mine) || (isLast && JSON.stringify(before) === JSON.stringify(mine))) {
          return false
        }
        kept = [mine, ...all.filter((one) => !isMine(one))].slice(0, MOST)
        await writeWhole(file, JSON.stringify({ version: VERSION, kept }))
        return true
      }),
    /** Null when the conversation now runs a version of its own. */
    keepChat: (sessionId: string, whose: string, run: ClaudeRun | null): Promise<boolean> =>
      next(async () => {
        const before = chats.get(sessionId)
        chats.delete(sessionId)
        if (run) {
          chats.set(sessionId, { whose, run })
        }
        const oldest = chats.size > MOST_CHATS ? chats.keys().next().value : undefined
        if (oldest !== undefined) {
          chats.delete(oldest)
        }
        return JSON.stringify(before) !== JSON.stringify(run ? { whose, run } : undefined)
      }),
    forget: (): Promise<boolean> =>
      next(async () => {
        kept = []
        chats.clear()
        for (const one of [`${file}.tmp`, file]) {
          await rm(one, { force: true, maxRetries: 5, retryDelay: 100 })
        }
        return true
      })
  }
}
export type ClaudeVersionsBook = ReturnType<typeof claudeVersionsBook>
