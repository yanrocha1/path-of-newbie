// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import type * as AtlasAnswers from '../atlas/atlas-answers'
import type * as AtlasProgress from '../atlas/atlas-progress'
import type * as AtlasStore from '../atlas/atlas-store'
import type * as Preferences from '../preferences/preferences-store'
import type * as ForgetMe from './forget-me'
import type * as Unfinished from './UnfinishedForget'
import type { StorageCopy } from './storage-copy'

/** What outlives the app. After `left` more changes the app is gone: nothing else reaches it. */
const disk = {
  files: new Map<string, string>(),
  points: null as string | null,
  damaged: null as string | null,
  copy: null as StorageCopy | null,
  /** What main erases: the question not sent and the instructions of the AIs. */
  copies: '',
  left: Infinity
}
const change = async (write: () => void): Promise<void> => {
  if (disk.left <= 0) {
    await new Promise(() => {})
  }
  disk.left -= 1
  write()
}
vi.mock('./storage-copy', () => ({
  keepStorageCopy: (copy: StorageCopy) => change(() => void (disk.copy = copy)),
  readStorageCopy: async () => disk.copy,
  dropStorageCopy: () => change(() => void (disk.copy = null))
}))

const eraseCopies = vi.fn()
const CHOICES = 'C:/data/app-preferences.json'
const api = {
  app: { getFloatingTerminalCwd: async () => 'C:/data' },
  fs: {
    readFile: async ({ filePath }: { filePath: string }) => {
      const content = disk.files.get(filePath)
      if (content === undefined) {
        throw new Error('ENOENT')
      }
      return { content, isBinary: false }
    },
    writeFile: ({ filePath, content }: { filePath: string; content: string }) =>
      change(() => void disk.files.set(filePath, content))
  },
  poe2Atlas: {
    readPoints: async () => ({ text: disk.points, hasDamaged: disk.damaged !== null }),
    keepPoints: async (text: string, forgetting: boolean) => {
      if (forgetting && disk.damaged) {
        await change(() => void (disk.damaged = 'only points'))
      }
      await change(() => void (disk.points = text))
    }
  },
  poe2Forget: { eraseCopies }
}

type App = typeof AtlasStore &
  typeof AtlasProgress &
  typeof AtlasAnswers &
  typeof Preferences &
  typeof ForgetMe &
  typeof Unfinished

let isOpeningAnew = false
let close: (() => void) | undefined
const place = document.body.appendChild(document.createElement('div'))
/** What the notice says; empty when there is none. */
const said = (): string => place.querySelector('section div')?.textContent ?? ''
const press = (name: string): void =>
  [...place.querySelectorAll('button')].find(({ textContent }) => textContent === name)?.click()

/** As the shell opens it. */
async function open(): Promise<App> {
  close?.()
  vi.resetModules()
  disk.left = Infinity
  isOpeningAnew = false
  const app = {
    ...(await import('../atlas/atlas-store')),
    ...(await import('../atlas/atlas-progress')),
    ...(await import('../atlas/atlas-answers')),
    ...(await import('../preferences/preferences-store')),
    ...(await import('./forget-me')),
    ...(await import('./UnfinishedForget'))
  }
  const { act, createElement } = await import('react')
  const root = (await import('react-dom/client')).createRoot(place)
  close = () => act(() => root.unmount())
  act(() => root.render(createElement(app.UnfinishedForget)))
  await act(async () => {
    await app.loadPreferences()
    await app.loadAtlasPoints()
  })
  // Whatever else an opening would do by itself had time to be done.
  await act(() => new Promise((resolve) => setTimeout(resolve, 5)))
  return isOpeningAnew ? open() : app
}

const SAID = /words about me|Someone|currency|"passed":\[103\]/
const onDisk = (): string =>
  [disk.files.get(CHOICES), disk.points, disk.damaged, disk.copies].join('\n')
const write = async (app: App, aboutMe: string): Promise<void> => {
  app.updatePreferences({ nickname: 'Someone', aboutMe })
  app.answerAtlas({ goals: ['currency'] } as never)
  app.changeAtlas('main', { placed: [101, 102], passed: [103] })
  await app.savePreferences()
}

beforeEach(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  localStorage.clear()
  sessionStorage.clear()
  Object.assign(disk, { points: null, damaged: null, copy: null, copies: '', left: Infinity })
  disk.files.clear()
  Object.assign(window, { api })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(location, 'reload').mockImplementation(() => void (isOpeningAnew = true))
  eraseCopies.mockReset().mockImplementation(async () => {
    await change(() => {
      disk.copies = ''
      localStorage.clear()
    })
    return true
  })
})

/** Closed in the middle of the request, after `left` changes reached the disk. */
const stopAt = async (app: App, left: number): Promise<void> => {
  disk.left = left
  void app.forgetMe()
  await new Promise((resolve) => setTimeout(resolve, 40))
  sessionStorage.clear()
}
const choices = (): Record<string, unknown> => JSON.parse(disk.files.get(CHOICES)!)
const everything = (): string =>
  JSON.stringify([...disk.files, disk.points, disk.damaged, disk.copies])
const FINISH = 'Terminar de apagar'
const KEEP = 'Deixar como está'
const HALF = { forgets: 1, storageRenewed: false }

/** As a file that came from another PC, or was written by another version, may say. */
const counted = (points: string, forgets: number): string =>
  JSON.stringify({ ...JSON.parse(points), forgets })

const half = (patch: object): void =>
  void disk.files.set(CHOICES, JSON.stringify({ ...choices(), ...patch }))

it.each<[string, () => void, boolean]>([
  ['nobody asked for anything', () => {}, false],
  ['more counted in the Atlas', () => void (disk.points = counted(disk.points!, 5)), false],
  ['a request that ended', () => half({ forgets: 5, storageRenewed: true }), false],
  ['a count written by hand', () => half({ forgets: -1, storageRenewed: false }), false],
  ['the choices of another PC, halfway', () => half({ ...HALF, aboutMe: 'words about me' }), true],
  ['the mark written by hand', () => half({ forgets: 99999, storageRenewed: 'no' }), true],
  ['the whole folder of another PC', () => (half(HALF), localStorage.clear()), true],
  [
    'halfway and the Atlas of another PC',
    () => (half(HALF), void (disk.points = counted(disk.points!, 7))),
    true
  ],
  ['halfway since many openings', () => (half(HALF), void (disk.damaged = 'currency')), true]
])('erases nothing when it opens with %s', async (_name, change, asks) => {
  const app = await open()
  await write(app, 'words about me')
  disk.copies = 'a question'
  change()
  const before = everything()
  for (let times = 0; times < 3; times += 1) {
    await open()
    expect(said() !== '').toBe(asks)
    expect(everything()).toBe(before)
    expect(eraseCopies).not.toHaveBeenCalled()
  }
})

it.each(Array.from({ length: 10 }, (_, left) => left))(
  'a "forget me" that stopped at %i changes waits for the press, and then erases what it said',
  async (left) => {
    const first = await open()
    await write(first, 'words about me')
    disk.damaged = 'currency'
    await stopAt(first, left)
    const app = await open()
    await write(app, 'other words')
    disk.copies = 'a new question'
    const before = everything()
    await open()
    const later = await open()
    expect(everything()).toBe(before)
    expect(later.usePoe2Preferences.getState()).toMatchObject({ aboutMe: 'other words' })
    if (!later.isForgetUnfinished(later.usePoe2Preferences.getState())) {
      // Before the first change, or after the last one: nothing is halfway.
      expect(said()).toBe('')
      return
    }
    expect(said()).toContain(
      'seu perfil, suas respostas no Atlas, perguntas que você não enviou e cópias antigas'
    )
    press(FINISH)
    await vi.waitFor(() => expect(said()).toBe(''))
    await later.savePreferences()
    expect(onDisk()).not.toMatch(/other words|new question/)
    expect(onDisk()).not.toMatch(SAID)
    expect(disk.points).toContain('"placed":[101,102]')
    await open()
    expect(said()).toBe('')
  }
)

it('leaves everything as it is, and asks no more', async () => {
  const app = await open()
  await write(app, 'words about me')
  half(HALF)
  disk.copies = 'a question'
  const later = await open()
  press(KEEP)
  await vi.waitFor(() => expect(said()).toBe(''))
  await later.savePreferences()
  await open()
  expect(said()).toBe('')
  expect(onDisk()).toContain('words about me')
  expect(disk.points).toContain('currency')
  expect(disk.copies).toBe('a question')
  expect(eraseCopies).not.toHaveBeenCalled()
})

it('says when something stayed, and asks again at the next opening', async () => {
  const app = await open()
  await write(app, 'words about me')
  half(HALF)
  await open()
  eraseCopies.mockResolvedValueOnce(false)
  press(FINISH)
  await vi.waitFor(() => expect(said()).toContain('uma cópia pode ter ficado'))
  await open()
  expect(said()).toContain('cópias antigas')
  expect(said()).not.toContain('seu perfil')
  press(FINISH)
  await vi.waitFor(() => expect(said()).toBe(''))
})

it('does not ask who never used it, not even when the choices are damaged', async () => {
  await write(await open(), 'words about me')
  disk.files.set(CHOICES, '{"nick')
  localStorage.clear()
  const app = await open()
  await app.savePreferences()
  expect(said()).toBe('')
  await open()
  expect(said()).toBe('')
})

it('forgets what the person asks to, in the copy of a damaged file too', async () => {
  const app = await open()
  await write(app, 'words about me')
  disk.damaged = 'currency'
  disk.copies = 'words about me'
  const forgetting = app.forgetMe()
  // Whoever asked is told in the settings how it went.
  expect(said()).toBe('')
  expect(await forgetting).toBe(true)
  await app.savePreferences()
  await open()
  expect(said()).toBe('')
  expect(onDisk()).not.toMatch(SAID)
  expect(disk.points).toContain('"placed":[101,102]')
})
