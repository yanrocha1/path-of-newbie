import type { FileAnswer } from '../game-files/game-files'
import type { BuildTools } from './build-tools'

let current: BuildTools | null = null

export function setBuildTools(tools: BuildTools | null): void {
  current = tools
}

/** The person's Stop, whichever the AI. */
export const stopBuildTools = (sessionId: string): void => current?.stop(sessionId)

/** The person sent a message, whichever the AI. */
export const personAsks = (sessionId: string): void => current?.asks(sessionId)

/** What each AI's own door calls. */
export async function runBuildTool(
  tool: string,
  args: unknown,
  sessionId: string
): Promise<FileAnswer> {
  return current
    ? current.run(tool, args, sessionId)
    : { text: 'Builds cannot be calculated now.', ok: false }
}
