import { randomUUID } from 'node:crypto'
import {
  isSamePlace,
  mayHaveArrived,
  NO_ACCOUNT,
  type AskedQuestion,
  type Birth,
  type OwnQuestion,
  type QuestionPlace,
  type SentQuestion
} from '../../../shared/poe2/windows/question'
import { AI_PROBLEMS, type QuestionNews } from '../../../shared/poe2/windows/windows-state'

/** For the app to say it has the question, and then for the AI to answer it. */
const QUESTION_WAIT_MS = 30_000
const ANSWER_WAIT_MS = 10 * 60_000

/** What is kept on the disk: the words not sent yet, where they were written, and whether they were
 *  on their way. */
export type KeptQuestion = {
  id: string
  text: string
  asked: boolean
  from: QuestionPlace | null
}

const empty = (): OwnQuestion => ({ id: randomUUID(), text: '', from: null, state: null })

/** The small window closes every time it hides, so its one question lives here: what was typed, and
 *  what became of it. */
export function createQuestionDesk(outside: {
  send: (question: SentQuestion) => void
  keep: (question: KeptQuestion | null) => void
  changed: () => void
  /** The conversation on the app's screen now, when there is one to ask in. */
  shown: () => QuestionPlace | null
}) {
  let own = empty()
  let waiting: ReturnType<typeof setTimeout> | undefined
  /** The last one that was being answered: its answer may still fail half way. */
  let answered: Pick<OwnQuestion, 'id' | 'text' | 'from'> | null = null

  const keep = (): void => {
    const { id, text, from, state } = own
    outside.keep(text ? { id, text, asked: mayHaveArrived(state), from } : null)
  }
  const become = (next: OwnQuestion): void => {
    own = next
    keep()
    outside.changed()
  }
  const wait = (id: string, ms: number): void => {
    clearTimeout(waiting)
    waiting = setTimeout(() => settle(id, 'unsure'), ms)
  }
  const settle = (id: string, outcome: QuestionNews): void => {
    if (outcome === 'waiting') {
      if (own.id === id && own.state === 'sending') {
        wait(id, ANSWER_WAIT_MS)
      }
      return
    }
    if (answered?.id === id && AI_PROBLEMS.some((problem) => problem === outcome)) {
      // The words come back, unless the person is already writing others.
      if (!own.text && own.state === null) {
        become({ ...answered, state: outcome, cut: true })
      }
      answered = null
      return
    }
    // Also after the wait was given up: a late answer is still the truth.
    if (own.id !== id || (own.state !== 'sending' && own.state !== 'unsure')) {
      return
    }
    clearTimeout(waiting)
    answered = outcome === 'sent' ? { id, text: own.text, from: own.from } : null
    become(outcome === 'sent' ? empty() : { ...own, state: outcome })
  }

  return {
    current: (): OwnQuestion => own,
    /** From the last time the app was open. One that was on its way may have arrived. */
    restore(kept: KeptQuestion | null): void {
      if (kept && !own.text && own.state === null) {
        const { id, text, from, asked } = kept
        own = { id, text, from, state: asked ? 'unsure' : null }
      }
    },
    write(id: string, text: string): void {
      // Words of a question that already left, or of an older one, change nothing.
      if (own.id === id && !mayHaveArrived(own.state) && own.text !== text) {
        const wasRefused = own.state !== null
        // It belongs to the conversation its first letter was written in, until it is all erased.
        const from = !text ? null : own.text ? own.from : outside.shown()
        // Other words do not make a conversation go on.
        own = text && own.state === 'ai-over' ? { ...own, text } : { id, text, from, state: null }
        keep()
        if (wasRefused) {
          outside.changed()
        }
      }
    },
    ask(question: AskedQuestion): void {
      // Any other number was already dealt with, and this one leaves only once.
      if (own.id !== question.id || mayHaveArrived(own.state)) {
        return
      }
      const { id, text, chat, here } = question
      if (own.state === 'ai-over' && !here) {
        return
      }
      const shown = outside.shown()
      const from = here || !own.text ? shown : own.from
      if (shown?.chat !== chat || !isSamePlace(from, shown)) {
        // The app moved on to another conversation, or the person did not choose this one.
        become({ ...own, text, state: 'other-chat' })
        return
      }
      const { ai, account } = shown
      if (account === NO_ACCOUNT) {
        // Nobody would answer. It waits here for the account it was written with to come back.
        const waitsFor = own.from?.ai === ai ? own.from.account : account
        become({ id, text, from: { ...shown, account: waitsFor }, state: 'ai-sign-in' })
        return
      }
      become({ id, text, from: shown, state: 'sending' })
      wait(question.id, QUESTION_WAIT_MS)
      outside.send({ ...question, ai, account })
    },
    settle,
    /** Somebody signed in to that AI: what was missing is there, and it leaves when the person says. */
    signedIn(ai: string): void {
      if (own.state === 'ai-sign-in' && own.from?.ai === ai) {
        const { id, text, from } = own
        become({ id, text, from, state: null })
      }
    },
    /** The conversation it was being written for exists now. */
    born({ as, id }: Birth): void {
      if (id && own.from?.chat === as) {
        own = { ...own, from: { ...own.from, chat: id } }
        keep()
      }
    },
    /** The person looked and decided: it had arrived, or it is to be asked once more. */
    decide(id: string, again: boolean): void {
      if (own.id === id && own.state === 'unsure') {
        become(again ? { ...own, id: randomUUID(), state: null } : empty())
      }
    },
    /** The app's page started over, so nobody there follows the question any more. */
    lost(): void {
      answered = null
      if (own.state === 'sending') {
        settle(own.id, 'unsure')
      }
    },
    forget(): void {
      clearTimeout(waiting)
      answered = null
      become(empty())
    }
  }
}
