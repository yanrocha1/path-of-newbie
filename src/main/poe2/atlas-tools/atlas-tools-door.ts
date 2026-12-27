import type { AtlasTool } from '../../../shared/poe2/atlas-tools/tool-names'
import type { FileAnswer } from '../game-files/game-files'

export type AtlasToolRunner = (
  tool: AtlasTool,
  args: unknown,
  sessionId: string
) => Promise<FileAnswer>

let current: AtlasToolRunner | null = null

export function setAtlasTools(run: AtlasToolRunner | null): void {
  current = run
}

/** What each AI's own door calls. */
export async function runAtlasTool(
  tool: AtlasTool,
  args: unknown,
  sessionId: string
): Promise<FileAnswer> {
  return current
    ? current(tool, args, sessionId)
    : { text: 'The Atlas cannot be read now.', ok: false }
}
