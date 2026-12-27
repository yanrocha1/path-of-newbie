import type { FilterTool } from '../../../shared/poe2/session-help/tool-names'
import type { FileAnswer } from '../game-files/game-files'

export type FilterToolRunner = (args: unknown, sessionId: string) => Promise<FileAnswer>

let current: FilterToolRunner | null = null
let neverSink: FilterToolRunner | null = null

export function setFilterTools(run: FilterToolRunner | null): void {
  current = run
}

export function setNeverSinkTool(run: FilterToolRunner | null): void {
  neverSink = run
}

/** What each AI's own door calls. */
export async function runFilterTool(
  tool: FilterTool,
  args: unknown,
  sessionId: string
): Promise<FileAnswer> {
  const run = tool === 'neversink_filter' ? neverSink : current
  return run ? run(args, sessionId) : { text: 'The item filter cannot be changed now.', ok: false }
}
