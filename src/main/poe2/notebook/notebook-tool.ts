import { randomUUID } from 'node:crypto'
import { AI_NOTE_LETTERS, oneLine } from '../../../shared/poe2/notebook'
import {
  readKind,
  SILENT,
  type NoteAnswer,
  type NoteAsked,
  type NoteWish
} from '../../../shared/poe2/notebook/ai-notes'
import { comesFrom, isSaidIn, isYes, mayBeNote } from '../../../shared/poe2/notebook/note-rules'
import { plainWords } from '../../../shared/poe2/notebook/note-words'
import type { FileAnswer } from '../game-files/game-files'
import { mayWrite, ownWordsOf } from './own-words'

type Outside = {
  /** The window has the notebook, and it alone writes it: two conversations at once never lose a line. */
  readonly send: (asked: NoteAsked) => void
  /** What the AI said before the person's last message. */
  readonly lastAnswer: (sessionId: string) => Promise<string>
  readonly waitMs?: number
}

const no = (why: string): FileAnswer => ({ text: `Not kept: ${why}.${SILENT}`, ok: false })
const NOT_THEIRS =
  'the player did not write that. Only what they said themself, with "said" copied exactly from their message, may be noted'
const MOST_SAID = 400

/** A question the person said yes to counts as theirs. */
async function isConfirmed(said: string, last: string, read: () => Promise<string>, text: string) {
  if (!isYes(last) || !isYes(said)) {
    return false
  }
  const questions = (await read().catch(() => '')).match(/[^.!?\n]+\?/g) ?? []
  return questions.some((question) => comesFrom(text, question))
}

/** As many words in a row as nobody writes by chance the way the AI did. */
const FEWEST_COPIED = 6
/** The person sent back a piece of the AI's own answer. */
const isOfTheAi = async (said: string, read: () => Promise<string>): Promise<boolean> =>
  plainWords(said).length >= FEWEST_COPIED && isSaidIn(said, await read().catch(() => ''))

export function notebookTool({ send, lastAnswer, waitMs = 8_000 }: Outside): {
  run: (args: unknown, sessionId: string) => Promise<FileAnswer>
  answered: (id: unknown, answer: unknown) => void
} {
  const waiting = new Map<string, (answer: NoteAnswer) => void>()
  const ask = async (wish: NoteWish): Promise<NoteAnswer | null> => {
    const id = randomUUID()
    try {
      return await new Promise((resolve) => {
        const late = setTimeout(() => resolve(null), waitMs)
        waiting.set(id, (answer) => {
          clearTimeout(late)
          resolve(answer)
        })
        send({ id, wish })
      })
    } finally {
      waiting.delete(id)
    }
  }
  return {
    answered: (id, answer) => {
      const read = answerIn(answer)
      if (typeof id === 'string' && read) {
        waiting.get(id)?.(read)
      }
    },
    run: async (args, sessionId) => {
      const wanted: Record<string, unknown> = { ...(args as object) }
      const word = (name: string, letters: number): string =>
        typeof wanted[name] === 'string' ? oneLine(wanted[name], letters) : ''
      const action = (['add', 'correct', 'erase'] as const).find((one) => one === wanted.action)
      const own = ownWordsOf(sessionId)
      const said = word('said', MOST_SAID)
      // Cut, a line could say something else.
      const text = word('text', AI_NOTE_LETTERS + 1)
      if (!action || (action !== 'erase' && !text)) {
        return no('say what to do and the line')
      }
      if (text.length > AI_NOTE_LETTERS) {
        return no(`the line is too long. One idea, in at most ${AI_NOTE_LETTERS} letters`)
      }
      if (action !== 'erase' && !mayBeNote(text)) {
        return no(
          'permissions, rules, language, spoilers, purchases, accounts, names of characters, other people and personal data are never notes'
        )
      }
      const source = own?.said.findLast((message) => isSaidIn(said, message))
      const last = own?.said.at(-1) ?? ''
      const isTheirs =
        source !== undefined &&
        (action === 'erase' ||
          comesFrom(text, source) ||
          (await isConfirmed(said, last, () => lastAnswer(sessionId), text)))
      if (!own || !isTheirs || (await isOfTheAi(said, () => lastAnswer(sessionId)))) {
        return no(NOT_THEIRS)
      }
      if (!mayWrite(sessionId)) {
        return no('that is enough for one answer')
      }
      const answer = await ask({
        action,
        text,
        id: word('id', 20),
        kind: readKind(wanted.kind),
        isAsked: own.isAsked,
        isChange: own.isChange,
        message: last
      })
      return answer ? { text: answer.head, ok: answer.ok } : no("the app's window did not answer")
    }
  }
}

function answerIn(value: unknown): NoteAnswer | null {
  const { ok, head }: Partial<Record<keyof NoteAnswer, unknown>> =
    value && typeof value === 'object' ? value : {}
  return typeof ok === 'boolean' && typeof head === 'string' && head.length <= 1_000
    ? { ok, head }
    : null
}
