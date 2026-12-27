import type { FileAnswer } from '../game-files/game-files'
import type { DocumentsDesk } from './documents-desk'

type Desk = Pick<DocumentsDesk, 'run' | 'personSays' | 'answerEnded'>
let current: Desk | null = null

export function setDocuments(desk: Desk | null): void {
  current = desk
}

/** What each AI's own door calls. */
export const runDocumentTool = async (args: unknown, sessionId: string): Promise<FileAnswer> =>
  current ? current.run(args, sessionId) : { text: 'There are no pages now.', ok: false }

/** What goes ahead of a message of the person that speaks of a page. */
export const documentsAhead = async (sessionId: string, words: string): Promise<string | null> =>
  current?.personSays(sessionId, words) ?? null

export function documentsAnswerEnded(sessionId: string, well: boolean): void {
  void current?.answerEnded(sessionId, well).catch((error: unknown) => {
    console.error('[poe2] a document that stopped was not marked', error)
  })
}
