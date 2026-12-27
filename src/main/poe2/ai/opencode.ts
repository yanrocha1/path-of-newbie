import type {
  RequestPermissionRequest,
  RequestPermissionResponse
} from '../../acp/generated/acp-protocol.generated'
import { DEFAULT_FREE_MODEL } from '../../../shared/poe2/free-models'
import { appToolNames } from '../../../shared/poe2/app-tools'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'
import { setOpenCodeSettingsAside } from './opencode-folder'
export { disallowedOpenCodeEnvKeys, filterOpenCodeHelperEnv } from './child-env-allowlist'

const DENIED = [
  'edit',
  'write',
  'patch',
  'bash',
  'shell',
  'execute',
  'task',
  'subagent',
  'skill',
  'lsp',
  'question',
  'webfetch',
  'generate_image',
  'browser',
  'external_directory'
]

/** The free service answers only a program that still has its ordinary tools, so these three stay on
 *  the list. None ever runs: 2.x blocks them by policy, and the app refuses whatever is asked. */
const LISTED = ['read', 'glob', 'grep']

/** The app's own tools run in the app. Those that read files refuse unless the player allowed them. */
const OWN_TOOLS = appToolNames(`${GAME_FILES_SERVER}_`)

const named = <T>(names: readonly string[], value: T) =>
  Object.fromEntries(names.map((name) => [name, value]))

/** 1.x applies the last matching rule, so what is allowed comes after the refusals. */
const RULES_V1 = {
  '*': 'deny',
  ...named(DENIED, 'deny'),
  ...named(LISTED, 'ask'),
  websearch: 'allow',
  ...named(OWN_TOOLS, 'allow')
}

/** 2.x also applies the last matching rule; its web search stays off. */
const rulesV2 = (ownTools: readonly string[]) => [
  ...['*', ...DENIED].map((action) => ({ action, resource: '*', effect: 'deny' })),
  ...LISTED.map((action) => ({ action, resource: '*', effect: 'ask' })),
  ...ownTools.map((action) => ({ action, resource: '*', effect: 'allow' }))
]

/** 2.x checks these after every rule and saved approval, for every agent; "allow" only lifts the
 *  refusal before it and never grants anything. */
const policiesV2 = (ownTools: readonly string[]) => [
  { action: 'tool.use', resource: '*', effect: 'deny' },
  ...ownTools.map((tool) => ({ action: 'tool.use', resource: `${tool}:*`, effect: 'allow' }))
]

/** An agent's own rules beat the general ones, so all of the program's own agents carry them too. */
const AGENTS = ['build', 'plan', 'general', 'explore']

/** Strictly recognizes OpenCode 1.x or 2.x; anything null, malformed or newer fails closed. */
export function parseOpenCodeMajorVersion(version: string | null | undefined): 1 | 2 | null {
  if (typeof version !== 'string') {
    return null
  }
  const match = /^v?(\d+)\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?$/.exec(version.trim())
  if (!match) {
    return null
  }
  const major = Number.parseInt(match[1]!, 10)
  return major === 1 || major === 2 ? major : null
}

/** What 2.x may do, with these tools of the app and nothing else. */
export function limitsV2(ownTools: readonly string[] = OWN_TOOLS) {
  const permissions = rulesV2(ownTools)
  return {
    permissions,
    policies: policiesV2(ownTools),
    default_agent: 'build',
    agents: { ...named(AGENTS, { permissions }), title: { disabled: true } }
  }
}

/** Everything OpenCode may do here. Replaces the player's inline settings, which could undo it. No
 *  title for the conversation: writing one sends the first question a second time. */
export function opencodeHelperConfig(input: { v2: boolean; instructionsFile?: string }): string {
  return JSON.stringify(
    input.v2
      ? {
          enabled_providers: ['opencode'],
          model: DEFAULT_FREE_MODEL,
          ...limitsV2()
        }
      : {
          enabled_providers: ['opencode'],
          model: DEFAULT_FREE_MODEL,
          permission: RULES_V1,
          default_agent: 'build',
          agent: { ...named(AGENTS, { permission: RULES_V1 }), title: { disable: true } },
          ...(input.instructionsFile ? { instructions: [input.instructionsFile] } : {})
        }
  )
}

/** Every start carries these, the listing of models too: it reads the folders above as a chat does,
 *  and 2.x runs the plugins it finds there. */
export const OPENCODE_SHUT = {
  OPENCODE_PURE: '1',
  OPENCODE_DISABLE_PROJECT_CONFIG: '1',
  OPENCODE_DISABLE_CLAUDE_CODE: '1',
  // 1.x offers each skill in a `.agents` folder above as a "/" command, and one can run a program.
  OPENCODE_DISABLE_EXTERNAL_SKILLS: '1'
} as const

/** Leaves out the person's own OpenCode setup (MCP servers, plugins, agents, AGENTS.md, CLAUDE.md):
 *  its config folder becomes `configHome`, an empty one. The sign-in is in the data folder. */
export function opencodeHelperEnv(configHome: string): Record<string, string> {
  return {
    XDG_CONFIG_HOME: configHome,
    OPENCODE_CONFIG_DIR: configHome,
    OPENCODE_CONFIG: '',
    ...OPENCODE_SHUT
  }
}

/** Builds the fail-closed OpenCode launch env for verified 1.x or 2.x; throws on missing text or unknown version. */
export async function buildOpenCodeHelperLaunch(input: {
  text: string
  version: string | null
  /** The conversation's own folder, one of the app's. */
  cwd: string
  emptyFolder: () => Promise<string>
  file: () => Promise<string>
  writeConfigDir: (dir: string, text: string) => Promise<void>
  releaseDir: (dir: string) => Promise<void>
}): Promise<{ env: Record<string, string>; release: () => Promise<void> }> {
  if (!input.text.trim()) {
    throw new Error('OpenCode cannot start without companion instructions and safety limits.')
  }
  const major = parseOpenCodeMajorVersion(input.version)
  if (major === null) {
    throw new Error(
      `OpenCode version "${input.version ?? 'unknown'}" is not recognized, so it did not start without safety limits.`
    )
  }
  if (major === 1) {
    await setOpenCodeSettingsAside(input.cwd)
  }
  const configDir = await input.emptyFolder()
  const release = () => input.releaseDir(configDir)
  await input.writeConfigDir(configDir, input.text).catch(async (error: unknown) => {
    await release()
    throw error
  })
  return {
    env: {
      ...opencodeHelperEnv(configDir),
      // 1.x looks for plugins in every folder above the conversation, the person's own included, even
      // with project settings off. It skips that only when the conversation is in its settings folder.
      ...(major === 1 ? { OPENCODE_CONFIG_DIR: input.cwd } : {}),
      OPENCODE_CONFIG_CONTENT: opencodeHelperConfig(
        major === 2 ? { v2: true } : { v2: false, instructionsFile: await input.file() }
      )
    },
    release
  }
}

/** The answer to anything OpenCode still asks to do; never an approval. */
export function opencodeHelperAnswer(
  request: Pick<RequestPermissionRequest, 'options'>
): RequestPermissionResponse {
  const reject = request.options.find((option) => option.kind === 'reject_once')
  return reject
    ? { outcome: { outcome: 'selected', optionId: reject.optionId } }
    : { outcome: { outcome: 'cancelled' } }
}
