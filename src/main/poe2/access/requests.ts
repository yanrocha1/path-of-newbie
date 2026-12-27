import { unwrapCodexPowerShell, unwrapShell } from '../../bots/bot-look-around-shell-syntax'
import type { AccessRequest } from './decide'

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
function field(from: unknown, name: string): string {
  const fields: Record<string, unknown> = Object(from)
  return text(fields[name])
}
const named = (...paths: readonly string[]): string[] => paths.filter((each) => each !== '')

/** Where a search goes: a pattern can name a folder of its own, beside the one it is given. */
export function searched(from: string, pattern: string): string[] {
  const fixed = pattern.split(/[*?[{]/)[0] ?? ''
  if (/^(~?[\\/]|[a-z]:)/i.test(fixed)) {
    return [from, fixed]
  }
  return fixed.includes('..') ? [from, `${from}/${fixed}`] : [from]
}

/** A tool of Claude's. A search with no folder starts in the one the conversation runs in. */
export function claudeRequest(tool: string, input: unknown, cwd: string): AccessRequest {
  return { ...claudeAsked(tool, input, cwd), ...(cwd ? { from: cwd } : {}) }
}

function claudeAsked(tool: string, input: unknown, cwd: string): AccessRequest {
  switch (tool) {
    case 'Read':
      return { kind: 'read', paths: named(field(input, 'file_path')) }
    case 'Glob':
      return {
        kind: 'search',
        contents: false,
        paths: searched(field(input, 'path') || cwd, field(input, 'pattern'))
      }
    case 'Grep':
      return {
        kind: 'search',
        contents: true,
        paths: searched(field(input, 'path') || cwd, field(input, 'glob')),
        only: field(input, 'glob')
      }
    case 'Write':
    case 'Edit':
      return { kind: 'edit', paths: named(field(input, 'file_path')) }
    case 'Bash':
    case 'PowerShell':
      return { kind: 'run', command: field(input, 'command') }
    case 'WebFetch':
      return { kind: 'web', url: field(input, 'url') }
    case 'WebSearch':
    case 'TaskStop':
      return { kind: 'harmless' }
    default:
      return { kind: 'other', paths: [] }
  }
}

/** What Codex asks before a command or a change of files; null for anything else it asks.
 *  `changed` are the files of the change and `erased` those it takes away, which come ahead of the request. */
export function codexRequest(
  method: string,
  params: unknown,
  changed: readonly string[],
  erased: readonly string[] = []
): AccessRequest | null {
  if (method === 'item/commandExecution/requestApproval') {
    const command = field(params, 'command')
    // It arrives inside a shell of Codex's own; what runs in it is what counts.
    return command
      ? {
          kind: 'run',
          command: unwrapCodexPowerShell(command) ?? unwrapShell(command),
          from: field(params, 'cwd')
        }
      : { kind: 'other', paths: [] }
  }
  return method === 'item/fileChange/requestApproval'
    ? { kind: 'edit', paths: changed, erases: erased }
    : null
}
