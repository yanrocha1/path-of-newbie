import { EventEmitter } from 'node:events'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const folder = mkdtempSync(path.join(tmpdir(), 'poe2-web-build-'))
vi.mock('electron', () => ({
  app: { getPath: (name: string) => path.join(folder, name) },
  shell: {}
}))

const { giveBuildFilesTo, takeBuildFile } = await import('./web-build-files')
const { emptyWaitingFolder } = await import('./web-files')
const { forgetPresses, openedByPerson, pressedByPerson } = await import('./trade-outside')

const PAGE = 7
const arrived = vi.fn()
const failed = vi.fn()

class FakeItem extends EventEmitter {
  savedAt = ''
  constructor(
    readonly name: string,
    readonly size = 20
  ) {
    super()
  }
  getFilename = (): string => this.name
  getTotalBytes = (): number => this.size
  getReceivedBytes = (): number => 0
  setSavePath = (at: string): void => void (this.savedAt = at)
  cancel = (): void => void this.emit('done', {}, 'cancelled')
  end(text: string): void {
    writeFileSync(this.savedAt, text)
    this.emit('done', {}, 'completed')
  }
}
const take = (item: FakeItem): boolean =>
  takeBuildFile(item as never, { id: PAGE, getURL: () => 'https://www.guia.com/build' } as never)
const waiting = (): string[] => readdirSync(path.join(folder, 'userData', 'web-files'))

beforeEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  emptyWaitingFolder()
  forgetPresses(PAGE)
  openedByPerson(PAGE)
  giveBuildFilesTo({ arrived, failed })
})
afterAll(() => rmSync(folder, { recursive: true }))

it('hands over the build the person pressed for, and leaves no file behind', async () => {
  pressedByPerson(PAGE)
  const item = new FakeItem('Lich.build')
  expect(take(item)).toBe(true)
  item.end('{"name":"é"}')
  await vi.waitFor(() =>
    expect(arrived).toHaveBeenCalledExactlyOnceWith({
      fileName: 'Lich.build',
      text: '{"name":"é"}',
      site: 'guia.com',
      guide: 'guia.com/build'
    })
  )
  await vi.waitFor(() => expect(waiting()).toEqual([]))
  expect(failed).not.toHaveBeenCalled()
})

it('leaves every other download to the question', () => {
  // Opening the page is no press in it.
  expect(take(new FakeItem('Lich.build'))).toBe(false)
  pressedByPerson(PAGE)
  for (const name of ['Lich.build.exe', 'Lich.zip', '.build', 'a/b.build', 'build']) {
    expect(take(new FakeItem(name)), name).toBe(false)
  }
  vi.useFakeTimers({ now: Date.now() + 21_000 })
  expect(take(new FakeItem('Lich.build'))).toBe(false)
})

it('gives up on what is too large or stops halfway', async () => {
  pressedByPerson(PAGE)
  expect(take(new FakeItem('Lich.build', 1024 * 1024 + 1))).toBe(true)
  await vi.waitFor(() => expect(failed).toHaveBeenCalledExactlyOnceWith('too-large'))
  // A site that does not say the size.
  const unsaid = new FakeItem('Lich.build', 0)
  take(unsaid)
  unsaid.end('x'.repeat(1024 * 1024 + 1))
  await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(2))
  const lost = new FakeItem('Lich.build')
  take(lost)
  lost.emit('updated', {}, 'interrupted')
  await vi.waitFor(() => expect(failed).toHaveBeenLastCalledWith('site-unreachable'))
  expect(arrived).not.toHaveBeenCalled()
})
