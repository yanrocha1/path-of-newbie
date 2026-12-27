import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type { AccessKind } from '../../../shared/poe2/access-asked'
import { pcTool, type PcTool } from '../../../shared/poe2/pc-tools'
import { aiAccess, decideForChat, providerOf } from '../access/ai-access'
import type { AccessRequest } from '../access/decide'
import { KEY_AGENT } from '../api-keys/key-agent'
import { hideKeys } from '../api-keys/key-store'
import { mayOpenAttachment } from '../attachments/attachments-door'
import { askPerson, changeShown } from './ask-person'
import { runCommand } from './pc-command'
import { editText, PcRefused, readText, searchFolder, writeText } from './pc-files'

type Answer = { text: string; ok: boolean }
type Task = {
  request: AccessRequest
  /** What the person's card says. */
  card: { kind: AccessKind; target: string; from?: string; change?: string }
  run: (signal: AbortSignal) => Promise<Answer>
}

/** OpenCode gives a tool up after half a minute, and a person may take longer over a card. */
export const HOLD_MS = 25_000
/** What is still written to the AI, which pays for each letter. */
const MOST_TOLD = 24_000

const refused = (text: string): Answer => ({ text, ok: false })
const DENIED =
  'The player did not allow this. Do not try it another way: ask them what they prefer.'

/** Only the AI on the person's own key has these; the others bring their own. */
export const hasPcTools = (sessionId: string): boolean => providerOf(sessionId) === KEY_AGENT

function textIn(args: unknown, name: string): string {
  const value: unknown = Object(args)[name]
  return typeof value === 'string' ? value : ''
}

/** One full path, the same for who decides and for who does it. */
function placeIn(args: unknown, name: string): string {
  const asked = textIn(args, name).trim()
  const home = aiAccess()?.homes.at(-1)
  const whole = home && /^~(?=$|[\\/])/.test(asked) ? path.join(home, asked.slice(1)) : asked
  if (!path.isAbsolute(whole)) {
    throw new PcRefused('Use the full path.')
  }
  return path.normalize(whole)
}

const said = async (text: Promise<string>): Promise<Answer> => ({ text: await text, ok: true })

function taskOf(tool: Exclude<PcTool, 'pc_wait'>, args: unknown, sessionId: string): Task {
  switch (tool) {
    case 'pc_read': {
      const file = placeIn(args, 'path')
      const line = Number(Object(args).from_line)
      return {
        request: { kind: 'read', paths: [file] },
        card: { kind: 'read', target: file },
        run: () => said(readText(file, Number.isInteger(line) && line > 0 ? line : 1))
      }
    }
    case 'pc_search': {
      const folder = placeIn(args, 'folder')
      const [name, text] = [textIn(args, 'name'), textIn(args, 'text')]
      const mayRead = (file: string): boolean =>
        decideForChat(sessionId, { kind: 'read', paths: [file] }).does !== 'deny'
      return {
        request: {
          kind: 'search',
          paths: [folder],
          contents: text !== '',
          ...(name ? { only: name } : {})
        },
        card: { kind: 'search', target: folder },
        run: (signal) => said(searchFolder(folder, { name, text }, mayRead, signal))
      }
    }
    case 'pc_write': {
      const file = placeIn(args, 'path')
      const text = textIn(args, 'text')
      return {
        request: { kind: 'edit', paths: [file] },
        card: { kind: 'edit', target: file, change: changeShown('', text) },
        run: () => said(writeText(file, text))
      }
    }
    case 'pc_edit': {
      const file = placeIn(args, 'path')
      const [old, next] = [textIn(args, 'old'), textIn(args, 'new')]
      return {
        request: { kind: 'edit', paths: [file] },
        card: { kind: 'edit', target: file, change: changeShown(old, next) },
        run: () => said(editText(file, old, next))
      }
    }
    case 'pc_run': {
      const command = textIn(args, 'command')
      if (!command.trim()) {
        throw new PcRefused('There is no command.')
      }
      const elsewhere = textIn(args, 'folder') ? placeIn(args, 'folder') : undefined
      const cwd = elsewhere ?? aiAccess()?.workspace
      if (!cwd) {
        throw new PcRefused('Commands cannot run now.')
      }
      return {
        request: { kind: 'run', command, ...(elsewhere ? { from: elsewhere } : {}) },
        card: { kind: 'run', target: command, ...(elsewhere ? { from: elsewhere } : {}) },
        run: (signal) => runCommand(command, cwd, signal)
      }
    }
  }
}

/** The shield first, then the person's card when it says so, and the shield once more after it. */
async function decideAndRun(
  tool: Exclude<PcTool, 'pc_wait'>,
  args: unknown,
  sessionId: string,
  signal: AbortSignal
): Promise<Answer> {
  const { request, card, run } = taskOf(tool, args, sessionId)
  const isAttached =
    request.kind === 'read' && (await mayOpenAttachment(sessionId, request.paths[0] ?? ''))
  if (!isAttached) {
    const first = decideForChat(sessionId, request)
    if (first.does === 'deny') {
      return refused(first.why)
    }
    if (first.does === 'ask' && !(await askPerson(sessionId, card, signal))) {
      return refused(DENIED)
    }
    const now = decideForChat(sessionId, request)
    if (now.does === 'deny') {
      return refused(now.why)
    }
  }
  return signal.aborted ? refused('Stopped by the player.') : run(signal)
}

type Work = { signal: AbortController; jobs: Map<string, Promise<Answer>> }
const working = new Map<string, Work>()

/** Stop, or the end of the conversation: what runs is ended and what waits becomes a no. */
export function stopPcTools(sessionId: string): void {
  working.get(sessionId)?.signal.abort()
  working.delete(sessionId)
}

const told = ({ text, ok }: Answer): Answer => {
  const safe = hideKeys(text)
  return {
    text: safe.length > MOST_TOLD ? `${safe.slice(0, MOST_TOLD)}\n(cut: it was longer)` : safe,
    ok
  }
}

async function waitFor(work: Work, id: string, holdMs: number): Promise<Answer> {
  const job = work.jobs.get(id)
  if (!job) {
    return refused('Nothing is waiting under that id.')
  }
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), holdMs)
  })
  const answer = await Promise.race([job, late])
  clearTimeout(timer)
  if (answer === null) {
    return {
      text: `Still waiting for the player or for the command. Call pc_wait with id "${id}", and say nothing meanwhile.`,
      ok: true
    }
  }
  work.jobs.delete(id)
  return told(answer)
}

/** The app does what this AI asks of the PC, by the same rule and the same cards as the others. */
export async function runPcTool(
  name: string,
  args: unknown,
  sessionId: string,
  holdMs = HOLD_MS
): Promise<Answer> {
  const tool = pcTool(name)
  if (tool === null || !hasPcTools(sessionId)) {
    return refused('This AI cannot do that here.')
  }
  const work = working.get(sessionId) ?? { signal: new AbortController(), jobs: new Map() }
  working.set(sessionId, work)
  if (tool === 'pc_wait') {
    return waitFor(work, textIn(args, 'id'), holdMs)
  }
  const id = randomUUID().slice(0, 8)
  work.jobs.set(
    id,
    decideAndRun(tool, args, sessionId, work.signal.signal).catch((error: unknown) => {
      if (error instanceof PcRefused) {
        return refused(error.message)
      }
      // Its code says enough: the message may carry a path of the person's PC.
      const { code, name: kind } = error as NodeJS.ErrnoException
      console.error('[poe2] a tool of the PC did not work', tool, code ?? kind)
      return refused(`It did not work (${code ?? 'unknown error'}).`)
    })
  )
  return waitFor(work, id, holdMs)
}
