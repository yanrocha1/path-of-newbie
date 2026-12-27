import { randomUUID } from 'node:crypto'
import type { WebContents } from 'electron'
import { WEB_CHANNELS, type WebAnswer, type WebEvent } from '../../../shared/poe2/web'

export type Question = {
  /** The page that asked. Null once it no longer matters that the page leaves. */
  page: number | null
  onAnswer: (answer: WebAnswer) => void
  onWithdrawn: () => void
}

/** What pages asked and is not over. Only main knows what each id stands for. */
const questions = new Map<string, Question>()
let appWindow: WebContents | null = null

export function talkToWindow(window: WebContents): void {
  appWindow = window
}

export function tellWindow(event: WebEvent): void {
  if (appWindow && !appWindow.isDestroyed()) {
    appWindow.send(WEB_CHANNELS.event, event)
  }
}

export function ask(question: Question): string {
  const id = randomUUID()
  questions.set(id, question)
  return id
}

export function forget(id: string): void {
  questions.delete(id)
}

/** An unknown id does nothing: the page may have left while the person was reading. */
export function answerQuestion(id: string, answer: WebAnswer): void {
  questions.get(id)?.onAnswer(answer)
}

/** The page went elsewhere or closed: what it asked for is refused. */
export function withdrawQuestions(page: number): void {
  for (const [id, question] of questions) {
    if (question.page === page) {
      questions.delete(id)
      question.onWithdrawn()
      tellWindow({ kind: 'withdrawn', id })
    }
  }
}
