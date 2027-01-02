import type { FileAnswer } from '../game-files/game-files'
import type { notebookTool } from './notebook-tool'

type Run = ReturnType<typeof notebookTool>['run']
let current: Run | null = null

export function setNotebookTool(run: Run | null): void {
  current = run
}

/** What each AI's own door calls. */
export const runNotebookTool = async (args: unknown, sessionId: string): Promise<FileAnswer> =>
  current ? current(args, sessionId) : { text: 'There is no AI memory now.', ok: false }
