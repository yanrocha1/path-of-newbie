import {
  runOf,
  toldByList,
  toldByRun,
  type ClaudeRun,
  type ClaudeTold
} from '../../../shared/poe2/claude-versions'
import type { ClaudeSession } from '../../claude/structured/claude-structured-session-state'
import type { ClaudeVersionsBook } from './versions-book'

type Keeper = {
  book: ClaudeVersionsBook
  /** The mark of the account kept in that folder; null for any other folder. */
  whoIn: (home: string) => Promise<string | null>
  changed: () => unknown
}

let keeper: Keeper | null = null
let work: Promise<unknown> = Promise.resolve()

/** Until then, and in Orca's own tests, what Claude says is not kept. */
export function keepClaudeVersions(next: Keeper | null): void {
  keeper = next
}

export const forgetClaudeVersions = async (): Promise<boolean> =>
  keeper ? await keeper.book.forget() : true

/** For tests: when everything told so far is kept. */
export const claudeVersionsKept = (): Promise<unknown> => work

type Session = Pick<ClaudeSession, 'options' | 'settingsObservation' | 'modelFallback'> & {
  initialization: Pick<ClaudeSession['initialization'], 'claudeConfigDir'>
}

const programOf = (told: unknown): string | null => {
  const { claude_code_version: program }: { claude_code_version?: unknown } = Object(told)
  return typeof program === 'string' ? program : null
}
const isFast = (session: Session): boolean => session.options.get('fastMode') === 'true'

function keep(
  session: Session,
  program: string | null,
  told: ClaudeTold | null,
  chat?: { id: string; run: ClaudeRun | null }
): void {
  const to = keeper
  if (!to) {
    return
  }
  const { claudeConfigDir } = session.initialization
  // One after the other: an answer is newer than the list the conversation opened with.
  work = work
    .then(async () => {
      const whose = await to.whoIn(claudeConfigDir)
      if (whose === null) {
        return
      }
      const isNewChat = chat ? await to.book.keepChat(chat.id, whose, chat.run) : false
      const isNew = told && program ? await to.book.keep(whose, program, told) : false
      if (isNew || isNewChat) {
        await to.changed()
      }
    })
    .catch((error: unknown) => console.warn('[poe2] the versions of Claude were not kept', error))
}

/** The answer to `initialize`, before any message: every name with the version it runs. */
export function noteClaudeOpening(session: Session, initialization: unknown): void {
  const { models }: { models?: unknown } = Object(initialization)
  keep(session, programOf(initialization), toldByList(models, isFast(session)))
}

/** The start of an answer names the version that runs it. */
export function noteClaudeAnswer(
  sessionId: string,
  session: Session,
  model: string,
  init: Record<string, unknown>
): void {
  // After a refusal Claude goes on in another model, which nobody asked for by name.
  // Nor while a change waits for its answer: this one may have started before or after it.
  if (session.modelFallback || session.settingsObservation?.pending) {
    return
  }
  // Not `appliedInputOptions`, which forgets the model whenever Fast is turned on.
  const run = runOf(session.options.get('model'), model, isFast(session))
  keep(session, programOf(init), run && toldByRun(run), { id: sessionId, run })
}
