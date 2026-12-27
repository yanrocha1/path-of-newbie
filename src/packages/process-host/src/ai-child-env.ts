import type { SpawnOptions } from 'node:child_process'
import { ANTIGRAVITY_OWN_ENV_KEYS, antigravityKeepsOwnLogin } from './antigravity-places'
import { keyVariableIn } from './ai-child-key'
import { openCodeInOwnHouse } from './opencode-places'

export { AI_KEY_VARIABLES } from './ai-child-key'
export { OPENCODE_PLACE_KEYS } from './opencode-places'

// poe2: last cut of the environment before an AI program (Claude, ChatGPT/Codex, OpenCode, Antigravity)
// opens.
// It lives beside the native spawn so conversation, login, version, usage and title all cross it, on
// any thread, whatever the caller merged before. Allowlist: an unknown name never reaches the AI.

export type AiProgram = 'claude' | 'codex' | 'opencode' | 'antigravity'

/** OS, locale, proxy and certificate variables a child needs to run. */
export const AI_CHILD_OS_ENV_KEYS: ReadonlySet<string> = new Set([
  'PATH',
  'PATHEXT',
  'COMSPEC',
  'SYSTEMROOT',
  'SYSTEMDRIVE',
  'WINDIR',
  'OS',
  'PROCESSOR_ARCHITECTURE',
  'PROCESSOR_IDENTIFIER',
  'PROCESSOR_LEVEL',
  'PROCESSOR_REVISION',
  'NUMBER_OF_PROCESSORS',
  'COMPUTERNAME',
  'USERNAME',
  'USERDOMAIN',
  'USERPROFILE',
  'HOME',
  'HOMEDRIVE',
  'HOMEPATH',
  'APPDATA',
  'LOCALAPPDATA',
  'PROGRAMDATA',
  'PROGRAMFILES',
  'PROGRAMFILES(X86)',
  'PROGRAMW6432',
  'COMMONPROGRAMFILES',
  'COMMONPROGRAMFILES(X86)',
  'COMMONPROGRAMW6432',
  'ALLUSERSPROFILE',
  'PUBLIC',
  'TEMP',
  'TMP',
  'TMPDIR',
  'PSMODULEPATH',
  'LANG',
  'LC_ALL',
  'LC_CTYPE',
  'TERM',
  'COLORTERM',
  'TZ',
  'SHELL',
  'USER',
  'LOGNAME',
  'XDG_CACHE_HOME',
  'XDG_RUNTIME_DIR',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'NODE_EXTRA_CA_CERTS',
  'NODE_USE_SYSTEM_CA',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'ALL_PROXY'
])

/** What the app itself hands a chat so its own tools can find their way back to it. */
const APP_CHAT_ENV_KEYS: readonly string[] = [
  'ORCA_ACP_DIRECT_MCP_AGENT',
  'ORCA_AGENT_HOOKS_DISABLED',
  'ORCA_AGENT_SESSION_ID',
  'ORCA_AGENT_SESSION_SPAWN_TOKEN',
  'ORCA_AGENT_SESSION_TOOL_TOKEN',
  'ORCA_BOT_TOOLS_TOKEN',
  'ORCA_CHAT_SCRATCH_DIR',
  'ORCA_CLI_COMMAND',
  'ORCA_ENVIRONMENT',
  'ORCA_MCP_TOKEN',
  'ORCA_PAIRING_CODE',
  'ORCA_REMOTE_PAIRING',
  'ORCA_STRUCTURED_SESSION',
  'ORCA_USER_DATA_PATH'
]

/** Non-credential variables of each AI. Logins live in files under the folders named here. */
export const AI_CHILD_OWN_ENV_KEYS: Readonly<Record<AiProgram, ReadonlySet<string>>> = {
  claude: new Set([
    'BROWSER',
    'CLAUDE_AGENT_SDK_VERSION',
    'CLAUDE_CODE_ARTIFACT',
    'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC',
    'CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS',
    'CLAUDE_CODE_ENTRYPOINT',
    'CLAUDE_CODE_GIT_BASH_PATH',
    'CLAUDE_CODE_SDK_READS_SESSION_STATE',
    'CLAUDE_CONFIG_DIR',
    'DISABLE_AUTOUPDATER',
    'DISABLE_ERROR_REPORTING',
    'DISABLE_TELEMETRY',
    'ENABLE_CLAUDEAI_MCP_SERVERS',
    'ORCA_CLAUDE_PROFILE_POINTER'
  ]),
  codex: new Set(['CODEX_HOME', 'CODEX_SQLITE_HOME', 'ORCA_CODEX_SHARED_LEASE']),
  opencode: new Set([
    'OPENCODE_CLIENT',
    'OPENCODE_ENABLE_QUESTION_TOOL',
    'OPENCODE_CONFIG_DIR',
    'OPENCODE_CONFIG_CONTENT',
    'OPENCODE_CONFIG',
    'OPENCODE_PURE',
    'OPENCODE_DISABLE_PROJECT_CONFIG',
    'OPENCODE_DISABLE_CLAUDE_CODE',
    'OPENCODE_DISABLE_EXTERNAL_SKILLS',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'XDG_STATE_HOME',
    'OPENCODE_DB',
    'OPENCODE_AUTH_CONTENT'
  ]),
  antigravity: new Set(ANTIGRAVITY_OWN_ENV_KEYS)
}

const APP_CHAT_ENV_KEY_SET: ReadonlySet<string> = new Set(APP_CHAT_ENV_KEYS)

export function isAiChildEnvKeyAllowed(ai: AiProgram, key: string): boolean {
  const upper = key.toUpperCase()
  return (
    AI_CHILD_OS_ENV_KEYS.has(upper) ||
    APP_CHAT_ENV_KEY_SET.has(upper) ||
    AI_CHILD_OWN_ENV_KEYS[ai].has(upper)
  )
}

/** Tests must ask for the stand-in AI by name; a leftover address in someone's Windows never does. */
export const FAKE_AI_FOR_TESTS_ENV = 'POE2_FAKE_AI_FOR_TESTS'
const FAKE_CLAUDE_KEYS: ReadonlySet<string> = new Set(['ANTHROPIC_BASE_URL', 'ANTHROPIC_API_KEY'])
const LOOPBACK_HTTP_URL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i

function readEnv(env: NodeJS.ProcessEnv, name: string): string | undefined {
  return Object.entries(env).find(([key]) => key.toUpperCase() === name)?.[1]
}

/** The delivered app runs as its own .exe, so there this is false whatever the environment says. */
export function fakeAiAllowed(
  env: NodeJS.ProcessEnv,
  execPath: string = process.execPath,
  hostEnv: NodeJS.ProcessEnv = process.env
): boolean {
  return (
    /^(?:electron|node|bun)(?:\.exe)?$/i.test(baseName(execPath)) &&
    hostEnv[FAKE_AI_FOR_TESTS_ENV] === '1' &&
    LOOPBACK_HTTP_URL.test((readEnv(env, 'ANTHROPIC_BASE_URL') ?? '').trim())
  )
}

/** poe2: a folder of the app that stands for the person's own wherever the app or an AI looks. */
export const OWN_HOUSE_ENV = 'POE2_OWN_HOUSE'
const HOUSE_KEYS: ReadonlySet<string> = new Set(['USERPROFILE', 'HOME', 'HOMEDRIVE', 'HOMEPATH'])

/** Without an account of the app, an AI would open with the login the person keeps on this PC. */
function inOwnHouse(ai: AiProgram, env: Record<string, string>, house: string): void {
  for (const key of Object.keys(env)) {
    if (HOUSE_KEYS.has(key.toUpperCase())) {
      delete env[key]
    }
  }
  const drive = /^[a-z]:/i.exec(house)?.[0] ?? ''
  Object.assign(env, {
    USERPROFILE: house,
    HOME: house,
    HOMEDRIVE: drive,
    HOMEPATH: house.slice(drive.length)
  })
  if (ai === 'claude' && !readEnv(env, 'CLAUDE_CONFIG_DIR')) {
    env.CLAUDE_CONFIG_DIR = `${house}\\.claude`
  }
  if (ai === 'codex' && !readEnv(env, 'CODEX_HOME')) {
    env.CODEX_HOME = `${house}\\.codex`
  }
  if (ai === 'opencode') {
    openCodeInOwnHouse(env, house)
  }
}

export function cutAiChildEnv(
  ai: AiProgram,
  env: NodeJS.ProcessEnv,
  allowFakeAi: boolean = fakeAiAllowed(env)
): Record<string, string> {
  const clean: Record<string, string> = {}
  const ownKey = ai === 'opencode' ? keyVariableIn(readEnv(env, 'OPENCODE_CONFIG_CONTENT')) : null
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) {
      continue
    }
    const upper = key.toUpperCase()
    // The app only ever sets this one empty, to blank a login that came from outside.
    if (upper === 'OPENCODE_AUTH_CONTENT' && value !== '') {
      continue
    }
    if (
      isAiChildEnvKeyAllowed(ai, upper) ||
      upper === ownKey ||
      (allowFakeAi && ai === 'claude' && FAKE_CLAUDE_KEYS.has(upper))
    ) {
      clean[key] = value
    }
  }
  const house = process.env[OWN_HOUSE_ENV]
  if (house) {
    inOwnHouse(ai, clean, house)
  }
  if (ai === 'antigravity') {
    antigravityKeepsOwnLogin(clean)
  }
  return clean
}

function baseName(file: string): string {
  return file.split(/[\\/]/).pop() ?? file
}

const DIRECT_PROGRAM = /^(claude|codex|opencode|agy|antigravity)2?(?:[-_.].*)?$/i
const SCRIPT_HOST = /^(?:node|electron|bun|bunx|deno|npx|pnpm|npm|yarn)(?:\.(?:exe|cmd))?$/i
const COMMAND_HOST =
  /^(?:cmd|powershell|pwsh|wsl|conhost|sh|bash|dash|zsh|fish|env|script|setsid|nohup)(?:\.exe)?$/i
const NAMED_IN_COMMAND =
  /(?:^|[\\/\s"'=&|;(])(claude|codex|opencode|agy|antigravity)2?(?:\.(?:exe|cmd|bat|ps1|[cm]?js))?(?=$|[\s"'&|;)])/i
const PACKAGE_PATHS: readonly (readonly [RegExp, AiProgram])[] = [
  [/@anthropic-ai[\\/]claude-(?:code|agent-sdk)/i, 'claude'],
  [/@openai[\\/]codex/i, 'codex'],
  [/[\\/]opencode-(?:ai|windows|linux|darwin)/i, 'opencode']
]

function asAi(name: string | undefined): AiProgram | null {
  const lower = name?.toLowerCase()
  if (lower === 'agy' || lower === 'antigravity') {
    return 'antigravity'
  }
  return lower === 'claude' || lower === 'codex' || lower === 'opencode' ? lower : null
}

function aiInText(text: string): AiProgram | null {
  for (const [pattern, ai] of PACKAGE_PATHS) {
    if (pattern.test(text)) {
      return ai
    }
  }
  // cmd.exe escapes with ^ and PowerShell with `, which would hide the name's edges.
  return asAi(NAMED_IN_COMMAND.exec(text.replace(/[\^`]/g, ''))?.[1])
}

/** A wrongly decoded token is noise. The outer script is plain ASCII; paths inside may use any script. */
const READABLE = {
  utf16le: /^[\t\n\r\x20-\x7e]+$/,
  utf8: /^[^\p{Cc}\ufffd]+$/u
} as const

/** The Windows login opens through PowerShell with its command in base64, itself holding base64. */
function aiInEncodedText(text: string, depth = 0): AiProgram | null {
  const found = aiInText(text)
  if (found || depth === 2) {
    return found
  }
  for (const token of text.match(/[A-Za-z0-9+/]{8,}={0,2}/g) ?? []) {
    const bytes = Buffer.from(token, 'base64')
    for (const encoding of ['utf16le', 'utf8'] as const) {
      const decoded = bytes.toString(encoding)
      const inner = READABLE[encoding].test(decoded) ? aiInEncodedText(decoded, depth + 1) : null
      if (inner) {
        return inner
      }
    }
  }
  return null
}

/** Which AI this launch opens, directly or through a shell, a script host or an encoded command. */
export function aiProgramOf(
  program: string,
  args: readonly string[] = [],
  shell = false
): AiProgram | null {
  const name = baseName(program)
  const direct = asAi(DIRECT_PROGRAM.exec(name)?.[1])
  if (direct) {
    return direct
  }
  if (shell) {
    return aiInEncodedText([program, ...args].join(' '))
  }
  if (COMMAND_HOST.test(name)) {
    return aiInEncodedText(args.join(' '))
  }
  if (SCRIPT_HOST.test(name) || name === baseName(process.execPath)) {
    const script = args.find((arg) => !arg.startsWith('-')) ?? ''
    return aiInText(script)
  }
  return null
}

/** Options with the environment cut when the launch opens an AI; anything else passes untouched. */
export function withAiChildEnv<T extends Pick<SpawnOptions, 'env' | 'shell'>>(
  program: string,
  args: readonly string[],
  options: T
): T {
  const ai = aiProgramOf(program, args, Boolean(options.shell))
  if (!ai) {
    return options
  }
  // No env means "inherit everything", which is exactly what must not happen here.
  const source = options.env ?? process.env
  const env = cutAiChildEnv(ai, source)
  // Our own .exe only runs a script instead of opening the app when told so.
  const asNode = readEnv(source, 'ELECTRON_RUN_AS_NODE')
  if (asNode !== undefined && !DIRECT_PROGRAM.test(baseName(program))) {
    env.ELECTRON_RUN_AS_NODE = asNode
  }
  return { ...options, env }
}
