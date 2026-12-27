import { APP_TOOLS } from '../../../shared/poe2/app-tools'
import { GAME_FILES_SERVER } from '../../../shared/poe2/game-files'
import type { AccessRequest } from '../access/decide'
import { searched } from '../access/requests'

/** A tool of the program, as it tells it. Its title is left out on purpose: the model writes it. */
export type AntigravityCall = {
  name?: string | null
  kind?: string | null
  rawInput?: unknown
  locations?: readonly { path: string }[] | null
}

export type AntigravityAsked =
  | { is: 'own'; tool: string }
  | { is: 'question' }
  /** Not of this app, or told in a way that leaves doubt about what it would touch. */
  | { is: 'unknown' }
  | { is: 'asked'; request: AccessRequest; change?: string }

const UNKNOWN: AntigravityAsked = { is: 'unknown' }

/** Its servers' tools come under the server's name; the person's own servers are never there. */
const OWN_TOOL = new RegExp(
  `^(?:mcp_{1,2})?${GAME_FILES_SERVER}(?:_[0-9a-f]{8})?(?:_{1,2}|[./:])([a-z_]+)$`
)
const SERVER_CALL = /^(?:call_|use_)?mcp(?:_tool)?$/

type Input = Record<string, unknown>
const inputOf = (value: unknown): Input =>
  value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {}

/** Every text under any of the spellings the program's versions use. */
const texts = (input: Input, names: readonly string[]): string[] => [
  ...new Set(
    names.flatMap((name) => {
      const value = input[name]
      return typeof value === 'string' && value !== '' ? [value] : []
    })
  )
]
/** Null when two spellings disagree: what the card shows could be the other one. */
const only = (input: Input, names: readonly string[]): string | null | undefined => {
  const found = texts(input, names)
  return found.length > 1 ? null : found[0]
}

const FILE = ['AbsolutePath', 'Path', 'TargetFile', 'FilePath', 'file_path', 'path']
const FOLDER = [
  'SearchDirectory',
  'SearchPath',
  'DirectoryPath',
  'AbsolutePath',
  'Path',
  'directory',
  'path'
]
const COMMAND = ['CommandLine', 'command_line', 'commandLine', 'command']
const RUNS_IN = ['Cwd', 'WorkingDirectory', 'working_dir', 'workingDir', 'cwd']
const URL_NAMES = ['Url', 'URL', 'url']
const PATTERN = ['Pattern', 'pattern', 'Includes', 'Glob', 'glob']
const WRITTEN = ['CodeContent', 'Content', 'content', 'ReplacementContent', 'new_string']
const REPLACED = ['TargetContent', 'old_string']

type Does = 'read' | 'list' | 'grep' | 'edit' | 'run' | 'web'
const TOOLS: Readonly<Record<string, Does | 'harmless' | 'question'>> = {
  view_file: 'read',
  read_file: 'read',
  view_file_outline: 'read',
  list_dir: 'list',
  find_by_name: 'list',
  grep_search: 'grep',
  write_to_file: 'edit',
  write_file: 'edit',
  edit_file: 'edit',
  multi_edit: 'edit',
  replace_file_content: 'edit',
  multi_replace_file_content: 'edit',
  run_command: 'run',
  read_url_content: 'web',
  // They reach nothing of the PC.
  search_web: 'harmless',
  ask_question: 'question'
}

/** Only for a call that came with no name, and only when its input says the same as its kind. */
function doesByKind(kind: string | null | undefined, input: Input): Does | null {
  const has = (names: readonly string[]): boolean => texts(input, names).length > 0
  switch (kind) {
    case 'execute':
      return has(COMMAND) ? 'run' : null
    case 'edit':
      return has(FILE) && !has(COMMAND) ? 'edit' : null
    case 'read':
      return has(FILE) && !has(COMMAND) && !has(URL_NAMES) ? 'read' : null
    case 'fetch':
      return has(URL_NAMES) && !has(COMMAND) ? 'web' : null
    default:
      return null
  }
}

/** The program may write a file as an address. */
function plainPath(path: string): string | null {
  if (!/^file:/i.test(path)) {
    return path
  }
  try {
    const { host, pathname } = new URL(path)
    const plain = decodeURIComponent(pathname)
    return host ? null : /^\/[a-z]:/i.test(plain) ? plain.slice(1) : plain
  } catch {
    return null
  }
}

function plainPaths(paths: readonly string[]): string[] | null {
  const plain = paths.map(plainPath)
  return plain.every((path) => path !== null) ? plain : null
}

const marked = (mark: string, words: readonly string[]): string[] =>
  words.flatMap((text) => text.split('\n').map((line) => `${mark} ${line}`))

function changeOf(input: Input): string {
  const chunks = ['ReplacementChunks', 'Edits', 'edits'].flatMap((name) => {
    const value = input[name]
    return Array.isArray(value) ? value.map(inputOf) : []
  })
  return [input, ...chunks]
    .flatMap((each) => [
      ...marked('-', texts(each, [...REPLACED, 'Target'])),
      ...marked('+', texts(each, [...WRITTEN, 'Replacement']))
    ])
    .join('\n')
}

function requestOf(does: Does, call: AntigravityCall, cwd: string): AntigravityAsked {
  const input = inputOf(call.rawInput)
  const touched = (call.locations ?? []).map(({ path }) => path).filter(Boolean)
  if (does === 'run') {
    const command = only(input, COMMAND)
    const from = only(input, RUNS_IN)
    const at = from ? plainPath(from) : from
    return !command || at === null
      ? UNKNOWN
      : { is: 'asked', request: { kind: 'run', command, from: at ?? cwd } }
  }
  if (does === 'web') {
    const url = only(input, URL_NAMES)
    return url ? { is: 'asked', request: { kind: 'web', url } } : UNKNOWN
  }
  if (does === 'read' || does === 'edit') {
    const paths = plainPaths([...new Set([...texts(input, FILE), ...touched])])
    if (!paths?.length) {
      return UNKNOWN
    }
    return does === 'read'
      ? { is: 'asked', request: { kind: 'read', paths, from: cwd } }
      : { is: 'asked', request: { kind: 'edit', paths, from: cwd }, change: changeOf(input) }
  }
  const folders = plainPaths(texts(input, FOLDER))
  const patterns = PATTERN.flatMap((name) => input[name] ?? [])
  if (!folders || !patterns.every((each) => typeof each === 'string')) {
    return UNKNOWN
  }
  const paths = (folders.length > 0 ? folders : [cwd]).flatMap((folder) =>
    patterns.length > 0 ? patterns.flatMap((pattern) => searched(folder, pattern)) : [folder]
  )
  return {
    is: 'asked',
    request: {
      kind: 'search',
      contents: does === 'grep',
      paths: [...new Set(paths)],
      from: cwd,
      ...(does === 'grep' && patterns.length === 1 ? { only: patterns[0] } : {})
    }
  }
}

function ownTool(name: string, input: Input): string | null {
  const direct = OWN_TOOL.exec(name)?.[1]
  const named = SERVER_CALL.test(name)
    ? OWN_TOOL.exec(
        `${only(input, ['ServerName', 'serverName', 'server_name', 'server']) ?? ''}/${
          only(input, ['ToolName', 'toolName', 'tool_name', 'tool']) ?? ''
        }`
      )?.[1]
    : undefined
  return APP_TOOLS.find((tool) => tool === (direct ?? named)) ?? null
}

/** What the call is, by what the program itself says of it. */
export function antigravityAsked(call: AntigravityCall, cwd: string): AntigravityAsked {
  const input = inputOf(call.rawInput)
  const name = call.name?.trim()
  if (!name) {
    const does = doesByKind(call.kind, input)
    return does ? requestOf(does, call, cwd) : UNKNOWN
  }
  const tool = ownTool(name, input)
  if (tool) {
    return { is: 'own', tool }
  }
  const does = Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined
  switch (does) {
    case undefined:
      return UNKNOWN
    case 'question':
      return { is: 'question' }
    case 'harmless':
      return { is: 'asked', request: { kind: 'harmless' } }
    default:
      return requestOf(does, call, cwd)
  }
}
