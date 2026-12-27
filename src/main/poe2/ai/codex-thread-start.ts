import { APP_TOOL_DEFINITIONS } from '../app-tool-list'
import { ASKS_ALWAYS } from './codex'

// poe2: apart from `codex.ts`, which Orca's small processes load too: with the tools in it, they would
// load the whole engine side, and the build refuses them for their size.

const BASE_INSTRUCTIONS =
  'You are a game helper inside a desktop app, not a coding assistant. The app asks the player before what needs their permission.'

/** An isolated thread has no tools, so this one is plain and what is the person's is left out piece
 *  by piece. Codex never saves it: each start opens a new one and is handed the conversation so far
 *  (`codexHelperHistory`). */
export function codexHelperThreadStart(developerInstructions?: string): Record<string, unknown> {
  return {
    ephemeral: true,
    dynamicTools: APP_TOOL_DEFINITIONS.map((tool) => ({ type: 'function', ...tool })),
    baseInstructions: BASE_INSTRUCTIONS,
    developerInstructions: developerInstructions || BASE_INSTRUCTIONS,
    ...ASKS_ALWAYS,
    sandbox: 'danger-full-access'
  }
}
