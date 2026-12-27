import { appToolNames } from '../../../shared/poe2/app-tools'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'

// poe2: apart from `claude.ts` for the same reason as `codex-thread-start.ts`.

/** The app's own tools run in the app. Those that read files refuse unless the player allowed them. */
export const APP_TOOLS = appToolNames(`mcp__${GAME_FILES_SERVER}__`)
const UNASKED_TOOLS = ['WebSearch', ...APP_TOOLS]

export const CLAUDE_HELPER_SETTINGS = {
  disableAllHooks: true,
  autoMemoryEnabled: false,
  disableClaudeAiConnectors: true,
  disableCommandPluginSources: true,
  disableSkillShellExecution: true,
  permissions: { allow: UNASKED_TOOLS }
} as const

/** CLI args for any background Claude probe (model/command catalog): zero personal settings, hooks, plugins or MCP. */
export const CLAUDE_HELPER_PROBE_ARGS: readonly string[] = [
  '--strict-mcp-config',
  '--setting-sources',
  '',
  '--settings',
  JSON.stringify(CLAUDE_HELPER_SETTINGS)
]

/** Keeps claude.ai account connectors (mail, calendar, files) and non-essential traffic/telemetry out. */
export const CLAUDE_HELPER_ENV: Readonly<Record<string, string>> = {
  ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1'
}
