import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { RUNTIME_CAPABILITIES } from '../../../shared/remote-runtime/protocol/protocol-version'
import { installPoe2IpcGuard } from '../ipc-guard'
import { AiAccess, setAiAccess } from './ai-access'

type Window = {
  /** What got past the filter to begin a conversation. */
  begun: unknown[]
  /** Orca's own refusal of what got there; without one, it breaks. */
  refusal?: object
}
let folder = ''

/** A window with the real filter behind it, where no conversation ever gets to begin. */
export function openWindow(): Window {
  folder = mkdtempSync(join(tmpdir(), 'poe2-beginning-'))
  const opened: Window = { begun: [] }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  setAiAccess(
    new AiAccess({
      userDataDir: folder,
      places: { homes: [folder], appData: folder, env: {} },
      cwd: () => folder
    })
  )
  let answer: (event: unknown, args: unknown) => unknown = () => undefined
  const ipc = {
    handle: (_channel: string, listener: typeof answer) => void (answer = listener),
    on: () => undefined
  }
  installPoe2IpcGuard(ipc, () => folder)
  ipc.handle('runtime:call', (_event, asked) => {
    const { method, params }: { method: string; params: unknown } = Object(asked)
    const reply = { id: 'test', _meta: { runtimeId: 'test' } }
    if (method === 'agentSession.createSupport') {
      return { ...reply, ok: true, result: { supported: true } }
    }
    if (method === 'agentSession.create') {
      opened.begun.push(params)
      if (opened.refusal) {
        return { ...reply, ok: true, result: { ok: false, refusal: opened.refusal } }
      }
    }
    return { ...reply, ok: false, error: { code: 'runtime_error', message: 'it broke' } }
  })
  vi.stubGlobal('api', {
    app: { getFloatingTerminalCwd: async () => folder },
    fs: {
      readFile: async () => {
        throw new Error('ENOENT')
      },
      writeFile: async () => {}
    },
    runtime: {
      getStatus: async () => ({ capabilities: [...RUNTIME_CAPABILITIES] }),
      call: async (asked: unknown) => structuredClone(await answer({}, structuredClone(asked)))
    }
  })
  return opened
}

export function closeWindow(): void {
  setAiAccess(null)
  rmSync(folder, { recursive: true, force: true })
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
}

export const SENTENCES = {
  pt: {
    value: 'O app não conhece este valor para esta opção.',
    untold: 'Leia antes o aviso do acesso total.',
    free: 'A IA grátis só usa modelos grátis.',
    key: 'A chave desta conversa não paga este modelo.',
    speed: 'Esta IA não oferece esta velocidade.'
  },
  en: {
    value: "The app doesn't know this value for this option.",
    untold: 'Read the full access warning first.',
    free: 'The free AI only uses free models.',
    key: "This conversation's key doesn't pay for this model.",
    speed: 'This AI does not offer this speed.'
  }
}
