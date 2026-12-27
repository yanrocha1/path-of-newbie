import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const folder = mkdtempSync(path.join(tmpdir(), 'poe2-web-'))
const showItemInFolder = vi.fn()
vi.mock('electron', () => ({
  app: { getPath: (name: string) => path.join(folder, name) },
  shell: { showItemInFolder }
}))

const { askAboutFile, emptyWaitingFolder, isProgram } = await import('./web-files')
const { answerQuestion, talkToWindow, withdrawQuestions } = await import('./web-questions')

type Sent = { kind: string; id: string; [field: string]: unknown }
let sent: Sent[]

class FakeItem extends EventEmitter {
  state = 'progressing'
  savedAt = ''
  paused = false
  resumable = true
  pause = (): void => void (this.paused = true)
  canResume = (): boolean => this.resumable
  resume = (): void => {
    this.paused = false
    this.state = 'progressing'
  }
  getFilename = (): string => 'lista.txt'
  getState = (): string => this.state
  getTotalBytes = (): number => 10
  getReceivedBytes = (): number => 5
  setSavePath = (at: string): void => void (this.savedAt = at)
  cancel = (): void => this.end('cancelled')
  end(state: string): void {
    this.state = state
    if (state === 'completed') {
      writeFileSync(this.savedAt, 'lista')
    }
    this.emit('done', {}, state)
  }
}

function start(): FakeItem {
  const item = new FakeItem()
  askAboutFile(
    { preventDefault: vi.fn() } as never,
    item as never,
    { id: 3, getURL: () => 'https://www.site.com/a' } as never
  )
  return item
}

const downloads = (): string[] => readdirSync(path.join(folder, 'downloads'))
const waiting = (): string[] => readdirSync(path.join(folder, 'userData', 'web-files'))
const ended = (saved: boolean): Promise<void> =>
  vi.waitFor(() => expect(sent.at(-1)).toMatchObject({ kind: 'file-ended', saved }))

beforeEach(() => {
  rmSync(path.join(folder, 'downloads'), { recursive: true, force: true })
  mkdirSync(path.join(folder, 'downloads'))
  emptyWaitingFolder()
  sent = []
  talkToWindow({ isDestroyed: () => false, send: (_: string, e: Sent) => sent.push(e) } as never)
})
afterAll(() => rmSync(folder, { recursive: true }))

it('knows a program by its name', () => {
  for (const name of ['a.exe', 'A.MSI', 'guia.pdf.lnk', 'a.exe. .', 'x.ps1']) {
    expect(isProgram(name)).toBe(true)
  }
  const listed =
    'msp msixbundle appxbundle application scf settingcontent-ms diagcab xll library-ms py ahk'
  for (const ending of listed.split(' ')) {
    expect(isProgram(`guia.${ending}`), ending).toBe(true)
  }
  expect(isProgram('build.xml')).toBe(false)
  expect(isProgram('exe')).toBe(false)
})

it('keeps a file out of Downloads until the person says yes, then only saves it', async () => {
  const item = start()
  expect(sent[0]).toMatchObject({ kind: 'wants-file', site: 'site.com', name: 'lista.txt' })
  expect(path.basename(item.savedAt)).toMatch(/^[0-9a-f-]{36}$/)
  item.end('completed')
  answerQuestion(sent[0].id, 'show')
  expect(showItemInFolder).not.toHaveBeenCalled()
  expect(downloads()).toEqual([])
  answerQuestion(sent[0].id, 'yes')
  await ended(true)
  expect(downloads()).toEqual(['lista.txt'])
  await vi.waitFor(() => expect(waiting()).toEqual([]))
  answerQuestion(sent[0].id, 'show')
  expect(showItemInFolder).toHaveBeenCalledWith(path.join(folder, 'downloads', 'lista.txt'))
})

it('receives nothing before the yes', () => {
  const item = start()
  expect(item.paused).toBe(true)
  answerQuestion(sent[0].id, 'yes')
  expect(item.paused).toBe(false)
})

it('asks a site that tired of waiting again, and gives up when it does not serve twice', async () => {
  for (const resumable of [true, false]) {
    sent = []
    const item = start()
    item.resumable = resumable
    item.state = 'interrupted'
    item.emit('updated', {}, 'interrupted')
    expect(item.state).toBe('interrupted')
    answerQuestion(sent[0].id, 'yes')
    expect(item.state).toBe(resumable ? 'progressing' : 'cancelled')
    item.end('cancelled')
  }
  await ended(false)
})

it('never writes over a file already there', async () => {
  writeFileSync(path.join(folder, 'downloads', 'lista.txt'), 'minha')
  const item = start()
  answerQuestion(sent[0].id, 'yes')
  item.end('completed')
  await ended(true)
  expect(downloads()).toHaveLength(2)
})

it('erases a file that arrived and was refused', async () => {
  start().end('completed')
  answerQuestion(sent[0].id, 'no')
  await ended(false)
  expect(downloads()).toEqual([])
  await vi.waitFor(() => expect(waiting()).toEqual([]))
})

it('cancels when refused or when the page leaves first', () => {
  const refused = start()
  answerQuestion(sent[0].id, 'no')
  expect(refused.state).toBe('cancelled')
  const left = start()
  withdrawQuestions(3)
  expect(left.state).toBe('cancelled')
})

it('keeps an accepted file coming after its page closes', () => {
  const item = start()
  answerQuestion(sent[0].id, 'yes')
  withdrawQuestions(3)
  expect(item.state).toBe('progressing')
  answerQuestion(sent[0].id, 'cancel')
  expect(item.state).toBe('cancelled')
})

it('gives up on a file that stops halfway, instead of waiting forever', async () => {
  const item = start()
  answerQuestion(sent[0].id, 'yes')
  item.emit('updated', {}, 'interrupted')
  expect(item.state).toBe('cancelled')
  await ended(false)
  expect(downloads()).toEqual([])
})

it('holds only a few at a time', () => {
  start()
  start()
  start()
  const event = { preventDefault: vi.fn() }
  askAboutFile(event as never, new FakeItem() as never, { id: 3, getURL: () => '' } as never)
  expect(event.preventDefault).toHaveBeenCalled()
  withdrawQuestions(3)
})
