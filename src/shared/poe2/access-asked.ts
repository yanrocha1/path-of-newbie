import type { AgentJournalApprovalItem } from '../agent-session/journal/agent-session-journal-types'

export const ACCESS_KINDS = ['read', 'search', 'edit', 'run', 'web', 'other'] as const
export type AccessKind = (typeof ACCESS_KINDS)[number]

/** What the person is asked, in the same words whichever AI it is. */
export type AccessAsked = {
  kind: AccessKind
  /** The file, folder, command or page, just as the AI named it. */
  target: string
  /** What would be written, when the AI told. */
  change: string | null
  /** The folder a command runs in, when it is not the conversation's own, which is empty. */
  from: string | null
  /** The end is missing: it was too long to come whole. */
  isCut: boolean
}

/** Marks that change how a text looks and not what it does, and gaps that push its end away. */
const UNSEEN =
  // oxlint-disable-next-line no-control-regex -- these are the characters shown by name
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g

/** Just as it is, with what the eye would miss written out. */
function inPlainSight(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(
      UNSEEN,
      (mark) => `⟨U+${mark.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}⟩`
    )
    .replace(/(?:[ \t]*\n){4,}/g, (gap) => `\n⟨↵ × ${gap.split('\n').length - 1}⟩\n`)
    .replace(/[ \t]{12,}/g, (gap) => ` ⟨␣ × ${gap.length}⟩ `)
}

const CLAUDE_KINDS: Partial<Record<string, AccessKind>> = {
  Read: 'read',
  Glob: 'search',
  Grep: 'search',
  Write: 'edit',
  Edit: 'edit',
  Bash: 'run',
  PowerShell: 'run',
  WebFetch: 'web'
}

/** One text of a tool's input, even when the end of a long one was cut off. */
function textIn(detail: string, name: string): string {
  try {
    const value: unknown = JSON.parse(detail)?.[name]
    return typeof value === 'string' ? value : ''
  } catch {
    const cut = new RegExp(`^\\s*"${name}": "((?:[^"\\\\]|\\\\.)*)`, 'm').exec(detail)?.[1] ?? ''
    try {
      const whole: string = JSON.parse(`"${cut}"`)
      return whole
    } catch {
      return cut
    }
  }
}

const prefixed = (mark: string, text: string): string =>
  text
    .split('\n')
    .map((line) => `${mark} ${line}`)
    .join('\n')

type Asked = Pick<AccessAsked, 'kind' | 'target' | 'change'>

function claudeAsked(kind: AccessKind, toolName: string, detail: string): Asked {
  const of = (name: string): string => textIn(detail, name)
  switch (kind) {
    case 'read':
      return { kind, target: of('file_path'), change: null }
    case 'search':
      // The pattern of names can lead to a folder of its own.
      return {
        kind,
        target:
          [of('path'), of(toolName === 'Glob' ? 'pattern' : 'glob')].filter(Boolean).join('\n') ||
          of('pattern'),
        change: null
      }
    case 'edit': {
      const [before, after] = [of('old_string'), of('new_string') || of('content')]
      const change = [before && prefixed('-', before), after && prefixed('+', after)]
      return { kind, target: of('file_path'), change: change.filter(Boolean).join('\n') || null }
    }
    case 'run':
      return { kind, target: of('command'), change: null }
    case 'web':
    case 'other':
      return { kind, target: of('url'), change: null }
  }
}

/** The title main writes for what OpenCode asks, which names nothing by itself. */
export function accessTitle(kind: AccessKind, target: string, from?: string): string {
  return `${kind}${from ? ` in ${JSON.stringify(from)}` : ''}: ${target}`
}

type Body = Pick<AgentJournalApprovalItem, 'title' | 'toolName' | 'detail' | 'description'>

const TITLE = /^(\w+)(?: in ("(?:[^"\\]|\\.)*"))?: ([\s\S]*)$/

function folderOf(body: Body): string {
  if (body.title === 'Run a command?') {
    return body.description ?? ''
  }
  const quoted = body.toolName ? undefined : TITLE.exec(body.title)?.[2]
  const folder: unknown = quoted ? JSON.parse(quoted) : ''
  return typeof folder === 'string' ? folder : ''
}

function isWhole(body: Body): boolean {
  if (!CLAUDE_KINDS[body.toolName ?? '']) {
    return true
  }
  try {
    JSON.parse(body.detail ?? '')
    return true
  } catch {
    return false
  }
}

export function accessAsked(body: Body): AccessAsked {
  const { kind, target, change } = asked(body)
  const folder = folderOf(body)
  return {
    kind,
    target: inPlainSight(target),
    change: change === null ? null : inPlainSight(change),
    from: folder && !/[\\/]floating-workspace[\\/]?$/.test(folder) ? inPlainSight(folder) : null,
    isCut: !isWhole(body)
  }
}

function asked(body: Body): Asked {
  const detail = body.detail ?? ''
  const claude = CLAUDE_KINDS[body.toolName ?? '']
  if (claude) {
    return claudeAsked(claude, body.toolName ?? '', detail)
  }
  // Codex's own two questions, in Orca's words.
  if (body.title === 'Run a command?') {
    return { kind: 'run', target: detail, change: null }
  }
  if (body.title === 'Apply file changes?') {
    const [files = '', ...change] = detail.split('\n\n')
    // Creating and deleting are said; changing is what the card already says.
    const target = files.replace(/^update /gm, '')
    return { kind: 'edit', target, change: change.join('\n\n') || null }
  }
  const [, kind, , target = ''] = TITLE.exec(body.title) ?? []
  const own = ACCESS_KINDS.find((each) => each === kind)
  return own
    ? { kind: own, target, change: detail || null }
    : { kind: 'other', target: [body.title, detail].filter(Boolean).join('\n'), change: null }
}
