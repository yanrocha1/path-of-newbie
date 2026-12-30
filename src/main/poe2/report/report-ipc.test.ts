import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Poe2ReportRequest } from '../../../shared/poe2/report'
import { unpackReport } from '../../../shared/poe2/report/sent-report'
import {
  oldPhoto,
  pretendPhoto,
  pretendService,
  pretendStorage
} from './pretend-report-service.test-data'
import { registerPoe2ReportHandlers } from './report-ipc'

type Handler = (event: { sender: string }, input: unknown) => Promise<unknown>

const { handlers, saveDialog, dataFolder, told } = vi.hoisted(() => ({
  dataFolder: { at: '' },
  told: vi.fn(),
  handlers: new Map<string, Handler>(),
  saveDialog: vi.fn()
}))

vi.mock('electron', () => ({
  app: { getPath: () => dataFolder.at },
  net: { isOnline: () => true },
  BrowserWindow: { fromWebContents: () => null },
  dialog: { showSaveDialog: saveDialog },
  ipcMain: { handle: (channel: string, handler: Handler) => handlers.set(channel, handler) },
  nativeImage: {
    createFromBuffer: () => ({
      isEmpty: () => false,
      getSize: () => ({ width: 10, height: 10 }),
      toJPEG: () => Buffer.from(oldPhoto())
    })
  }
}))
vi.mock('../../ipc/renderer-requests/app-restart-request', () => ({
  isOrcaAppWindowRenderer: (sender: unknown) => sender === 'app'
}))
vi.mock('../../ipc/ui', () => ({ sendToTrustedUIRenderer: told }))
vi.mock('./report-facts', () => ({
  readReportIdentity: (accounts: string[]) => ({
    appFolders: [],
    folders: ['C:\\Users\\Mariana'],
    names: ['Mariana', 'PC-DA-MARI', ...accounts]
  }),
  collectReportFacts: async () => ({
    now: new Date('2026-12-23T14:30:00Z'),
    version: '0.1.1',
    system: 'Windows',
    memoryBytes: { total: 1, free: 1, app: 1 },
    errors: [
      {
        at: '2026-12-23T14:00:00.000Z',
        text: 'open: EPERM C:\\Users\\Mariana\\x.txt em PC-DA-MARI, mari@exemplo.com'
      }
    ],
    build: JSON.stringify({ class: 'Witch' })
  })
}))

/** A picture whose file also says where it was taken. */
const PLACE = new TextEncoder().encode('EXIF\u0010\0\0\0GPS -23.55 -46.6')
const LOCATED = new Uint8Array([
  ...pretendPhoto().subarray(0, 12),
  ...PLACE.subarray(0, 24),
  ...pretendPhoto().subarray(12)
])

const REQUEST: Poe2ReportRequest = {
  happened: 'Mariana viu a tela sumir com Zezinho',
  kind: 'broken',
  screen: 'playing',
  language: 'pt',
  ai: 'opencode',
  errors: [],
  includeFacts: true,
  item: null,
  includeBuild: false,
  conversation: null,
  images: []
}
const call = (channel: string, input: unknown, sender = 'app'): Promise<unknown> =>
  handlers.get(channel)!({ sender }, input)
const preview = async (
  request: Poe2ReportRequest = REQUEST
): Promise<{ id: unknown; summary: string }> => {
  const shown = await call('poe2-report:preview', request)
  expect(shown).toMatchObject({
    ok: true,
    id: expect.any(String),
    summary: expect.any(String),
    extras: null
  })
  return {
    id: Reflect.get(Object(shown), 'id'),
    summary: String(Reflect.get(Object(shown), 'summary'))
  }
}

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-report-'))
  dataFolder.at = folder
  registerPoe2ReportHandlers({ getCurrent: async () => null }, () => ['Zezinho'])
})
afterEach(async () => {
  saveDialog.mockReset()
  await rm(folder, { recursive: true, force: true })
})

it('answers only the app window', async () => {
  await expect(call('poe2-report:preview', REQUEST, 'page')).rejects.toThrow('Unauthorized')
  const { id, summary } = await preview()
  await expect(call('poe2-report:save', { id, summary, extras: null }, 'page')).rejects.toThrow(
    'Unauthorized'
  )
  expect(saveDialog).not.toHaveBeenCalled()
})

it('saves what the person left on screen, where the person chose, and tells the window no path', async () => {
  const { id, summary } = await preview()
  expect(summary).toContain('viu a tela sumir')
  expect(summary).not.toContain('Mariana')
  const edited = summary.replace('viu a tela sumir', 'a tela sumiu')
  const filePath = path.join(folder, 'relato.html')
  saveDialog.mockResolvedValue({ canceled: false, filePath })
  expect(await call('poe2-report:save', { id, summary: edited, extras: null })).toBe('saved')
  const saved = await readFile(filePath, 'utf8')
  expect(saved).toContain(edited)
  expect(saved).not.toContain('viu a tela sumir')
})

it('never saves a report that is not the one on screen', async () => {
  const { id, summary } = await preview()
  const good = { id, summary, extras: null }
  for (const other of [
    id,
    null,
    undefined,
    { id },
    { ...good, id: 'other' },
    { ...good, path: 'C:\\x' },
    { ...good, extras: 'a build nobody ticked' },
    { ...good, summary: 'a'.repeat(400_001) }
  ]) {
    expect(await call('poe2-report:save', other)).toBe('expired')
  }
  await call('poe2-report:preview', { ...REQUEST, path: 'C:\\x' })
  expect(await call('poe2-report:save', good)).toBe('expired')
  expect(saveDialog).not.toHaveBeenCalled()
})

it('writes one report at a time', async () => {
  const [first, second] = await Promise.all([
    call('poe2-report:preview', REQUEST),
    call('poe2-report:preview', REQUEST)
  ])
  expect(first).toMatchObject({ ok: true })
  expect(second).toEqual({ ok: false, reason: 'refused' })
  await preview()
})

describe('sending', () => {
  const NUMBER = '3f0c2b6e-5d0f-4c39-9d5e-0a1b2c3d4e5f'
  const PNG = new Uint8Array(33)
  PNG.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  PNG[19] = 10
  PNG[23] = 10
  let kept: ReturnType<typeof pretendStorage>
  let service: Awaited<ReturnType<typeof pretendService>>
  beforeEach(async () => {
    kept = pretendStorage()
    service = await pretendService(kept.settings)
    registerPoe2ReportHandlers({ getCurrent: async () => null }, () => ['Zezinho'], service.address)
  })
  afterEach(() => void service.server.close())
  const arrived = () => kept.reports().map((bytes) => unpackReport(bytes))

  it('is not there without an address', async () => {
    expect(await call('poe2-report:can-send', undefined)).toBe(true)
    registerPoe2ReportHandlers({ getCurrent: async () => null })
    expect(await call('poe2-report:can-send', undefined)).toBe(false)
    const { id, summary } = await preview()
    const send = { id, summary, extras: null, number: NUMBER }
    expect(await call('poe2-report:send', send)).toBe('refused')
    expect(arrived()).toEqual([])
  })

  it('takes by itself only the version, the system, the screen and the errors, with nothing personal', async () => {
    const { id, summary } = await preview({
      ...REQUEST,
      errors: ['TypeError: C:\\Users\\Mariana\\AppData\\a.js de Zezinho em PC-DA-MARI'],
      images: [LOCATED, LOCATED]
    })
    // Showing it sent nothing.
    expect(arrived()).toEqual([])
    const send = { id, summary, extras: null, number: NUMBER }
    expect(await call('poe2-report:send', send)).toBe('sent')
    const [report] = arrived()
    expect(report).toMatchObject({ id: NUMBER, text: summary, extras: null })
    expect(report?.photos).toEqual([pretendPhoto(), pretendPhoto()])
    const raw = new TextDecoder().decode(kept.reports()[0])
    expect(raw).not.toContain('GPS')
    expect(raw).not.toMatch(/mariana|zezinho|pc-da-mari|exemplo|C:/i)
    const automatic = summary.slice(summary.indexOf('O APP E O COMPUTADOR'))
    expect(automatic.split('\n\n')[0]?.split('\n')).toEqual([
      'O APP E O COMPUTADOR',
      'Versão do app: 0.1.1',
      'Sistema: Windows',
      'Tela aberta: Jogando'
    ])
    expect(automatic).toMatch(/TypeError[\s\S]*EPERM/)
    expect(report?.about).toEqual({
      kind: 'broken',
      screen: 'playing',
      version: '0.1.1',
      error: expect.stringMatching(/^TypeError/),
      lock: expect.any(String)
    })
    // Its secret never leaves with it, and the window never gets it.
    const list = await readFile(path.join(folder, 'poe2-reports', 'list.json'), 'utf8')
    const { secret } = JSON.parse(list).reports[0]
    expect(raw).not.toContain(secret)
    expect(
      JSON.stringify([told.mock.calls, await call('poe2-report:mine', undefined)])
    ).not.toContain(secret)
  })

  it('sends what the person left on screen, and nothing that is not it', async () => {
    const { id, summary } = await preview()
    const good = { id, summary: 'só isto', extras: null, number: NUMBER }
    for (const other of [
      null,
      { ...good, number: '1' },
      { ...good, id: 'other' },
      { ...good, address: 'https://elsewhere.invalid' },
      { ...good, extras: 'a build nobody ticked' }
    ]) {
      expect(await call('poe2-report:send', other)).toBe('expired')
    }
    await expect(call('poe2-report:send', good, 'page')).rejects.toThrow('Unauthorized')
    expect(await call('poe2-report:send', { ...good, summary: ' ' })).toBe('empty')
    expect(arrived()).toEqual([])
    expect(summary).toContain('viu a tela sumir')
    expect(await call('poe2-report:send', good)).toBe('sent')
    expect(arrived()[0]?.text).toBe('só isto')
    // What they took out of the text does not leave beside it.
    expect(arrived()[0]?.about).toMatchObject({ screen: null, version: null, error: null })
  })

  it('refuses one with nothing written and no picture', async () => {
    const { id, summary } = await preview({ ...REQUEST, happened: '  ' })
    const send = { id, summary, extras: null, number: NUMBER }
    expect(await call('poe2-report:send', send)).toBe('empty')
    expect(arrived()).toEqual([])
  })

  it('leaves out the version, the system and the errors when the person unticks them', async () => {
    const { id, summary } = await preview({
      ...REQUEST,
      errors: ['TypeError: x'],
      includeFacts: false
    })
    expect(summary).not.toMatch(/0\.1\.1|Windows|TypeError|EPERM/)
    expect(summary).toContain('Tela aberta: Jogando')
    await call('poe2-report:send', { id, summary, extras: null, number: NUMBER })
    expect(arrived()[0]?.about).toMatchObject({ screen: 'playing', version: null, error: null })
  })

  it('photographs nothing for a window that is not of the app', async () => {
    const page = {
      capturePage: async () => ({ isEmpty: () => false, toPNG: () => Buffer.from(PNG) })
    }
    const photo = handlers.get('poe2-report:photo')!
    await expect(photo({ sender: page as never }, undefined)).rejects.toThrow('Unauthorized')
    expect(arrived()).toEqual([])
  })
})
