import { cutTo } from '../../../shared/poe2/documents/document-words'
import { headKind } from '../../../shared/poe2/documents/document-names'
import { visible } from '../../../shared/poe2/documents'
import { markdownPage } from './markdown-page'
import { HEAD } from '../../../shared/poe2/documents/read-document'

export type Asked = {
  readonly action: 'list' | 'read' | 'write' | 'remove'
  readonly id: string
  readonly text: string
  /** Undefined when the AI did not say. */
  readonly more: boolean | undefined
}

const ACTIONS: Readonly<Record<string, Asked['action']>> = {
  list: 'list',
  listar: 'list',
  read: 'read',
  get: 'read',
  ler: 'read',
  write: 'write',
  create: 'write',
  update: 'write',
  escrever: 'write',
  criar: 'write',
  atualizar: 'write',
  remove: 'remove',
  delete: 'remove',
  excluir: 'remove'
}

const isHead = (line: string, kinds?: readonly string[]): boolean => {
  const kind = HEAD.exec(visible(line.slice(0, 400)))?.[1]
  const known = kind === undefined ? null : headKind(kind)
  return known !== null && (kinds?.includes(known) ?? true)
}

/** What the AI said around the page goes: "Sure! Here it is:", the fence, and the goodbye after it. */
export function pageAlone(written: string): string {
  // Some programs escape the line breaks twice.
  const text = /\n/.test(written) ? written : written.replaceAll('\\r', '').replaceAll('\\n', '\n')
  // `[passos: What to do]` is `[passos] What to do`.
  const lines = text
    .split(/\r\n?|\n/)
    .map((line) => line.replace(/^([#*>\s]{0,8}\[[\p{L} ]{2,20}):\s*([^\]]+)\]/u, '$1] $2'))
  const fence = (line: string): boolean => /^\s*(?:`{3,}|~{3,})/.test(line)
  const first = lines.findIndex((line) => isHead(line))
  if (first === -1) {
    return markdownPage(text) ?? text.trim()
  }
  // Fields may come ahead of the first piece, when the head of the page was forgotten.
  const isField = (line: string): boolean => /^\s*[\p{L} ]{2,20}:\s*\S/u.test(line)
  let from = first
  while (!isHead(lines[first]!, ['page']) && from > 0 && isField(lines[from - 1]!)) {
    from -= 1
  }
  const isFenced = lines.slice(0, first).some(fence)
  const end = isFenced ? lines.findIndex((line, at) => at > first && fence(line)) : -1
  return lines
    .slice(from, end === -1 ? undefined : end)
    .filter((line) => !fence(line))
    .join('\n')
    .trim()
}

/** The text ends inside a mark or right after the dash of a line: the AI ran out of room. */
export function looksCut(text: string): boolean {
  const last = text.trimEnd().split('\n').at(-1) ?? ''
  const isOpen = (from: string, to: string): boolean =>
    last.lastIndexOf(from) > last.lastIndexOf(to)
  return (
    isOpen('{', '}') ||
    isOpen('[', ']') ||
    (last.match(/\*\*/g) ?? []).length % 2 === 1 ||
    /^\s*(?:[-*•]|\d{1,3}[.)])$|[,:|]$|\|\s*https?:?\/{0,2}$/.test(last.trimEnd())
  )
}

const words = (raw: unknown): string =>
  typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : ''

/** The arguments themselves, also from who sends them as text. */
function given(args: unknown): Partial<Record<string, unknown>> {
  let raw = args
  if (typeof args === 'string') {
    try {
      raw = JSON.parse(args)
    } catch {
      return {}
    }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {}
}

/** A name said apart from the page goes to its head. */
function withTitle(text: string, title: string): string {
  const isPart = text === '' || title === '' || !isHead(text.split('\n')[0]!)
  return isPart || isHead(text.split('\n')[0]!, ['page', 'tab'])
    ? text
    : `[pagina] ${title}\n${text}`
}

/** What a small AI writes in the place of our words is understood too. */
export function readAsked(args: unknown): Asked | null {
  const raw = given(args)
  const first = (...names: readonly string[]): unknown =>
    names.map((name) => raw[name]).find((value) => value !== undefined && value !== null)
  const text = words(first('text', 'content', 'texto', 'conteudo', 'body', 'page'))
  const id = cutTo(words(first('id', 'document', 'documento', 'document_id')).trim(), 200)
  const title = cutTo(
    words(first('title', 'titulo', 'name'))
      .split('\n')[0]!
      .trim(),
    200
  )
  const said = words(first('action', 'acao')).trim().toLowerCase()
  const action = said ? ACTIONS[said] : text.trim() ? 'write' : id ? 'read' : 'list'
  const more = first('more', 'mais')
  return action
    ? {
        action,
        id,
        // With an id it is a part of a page that has its name.
        text: id ? pageAlone(text) : withTitle(pageAlone(text), title),
        more: more === undefined ? undefined : more === true || more === 'true'
      }
    : null
}
