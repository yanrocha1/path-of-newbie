// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Store from './preferences-store'
import {
  loadPreferences,
  parsePreferences,
  savePreferences,
  updatePreferences,
  usePoe2Preferences
} from './preferences-store'

const FIRST_RUN = {
  setupDone: false,
  readyToPlaySeen: false,
  asksName: true,
  language: 'pt',
  gameLanguage: 'en',
  gameTexts: 'app',
  spoilers: false,
  ai: 'opencode',
  character: 'none',
  build: '',
  forgets: 0,
  storageRenewed: false,
  art: 'class',
  textSize: 'normal',
  motion: true,
  levelingView: 'road',
  lastMap: true,
  aiOptions: {},
  aiLater: false,
  chatWidth: null,
  panelHidden: false,
  chatOpen: false,
  chats: {},
  chatCharacters: {},
  chatFaces: {},
  chatFollows: {},
  chatBuilds: { builds: {}, of: {}, whose: {}, current: '' },
  chatListOpen: null,
  notes: null,
  noteAbout: {},
  erased: [],
  learns: true,
  asks: [],
  asksRefused: [],
  learnChats: [],
  suggestsNext: true,
  suggested: [],
  nickname: '',
  agentName: '',
  agentFace: 'newbie',
  agentStyle: 'direct',
  aboutMe: ''
}

describe('parsePreferences', () => {
  it('keeps saved choices and never turns spoilers on from damaged data', () => {
    const saved = {
      ...FIRST_RUN,
      setupDone: true,
      language: 'en',
      ai: 'claude',
      aiLater: true,
      spoilers: true,
      gameLanguage: 'pt',
      gameTexts: 'app',
      art: 'off',
      motion: false,
      levelingView: 'list'
    }
    expect(parsePreferences(JSON.stringify(saved))).toEqual(saved)
    expect(parsePreferences(null)).toEqual(FIRST_RUN)
    // Saved by a version that asked for no name, finished or not.
    expect(parsePreferences('{"setupDone":false}').asksName).toBe(false)
    expect(parsePreferences('{broken')).toEqual(FIRST_RUN)
    expect(parsePreferences('{"character":"build","build":"abc-1"}')).toEqual({
      ...FIRST_RUN,
      character: 'build',
      build: 'abc-1'
    })
    expect(
      parsePreferences('{"spoilers":"yes","ai":"removed","character":"lich","art":"gone"}')
    ).toEqual(FIRST_RUN)
  })
})

describe('the build the AI is told about', () => {
  it('keeps the same conversation when the numbers of the same build arrive', () => {
    const saved = JSON.stringify({ character: 'build', build: 'with-numbers', buildId: 'plain' })
    expect(parsePreferences(saved).build).toBe('plain')
  })

  it('still reads choices saved before the build had an id', () => {
    expect(parsePreferences(JSON.stringify({ character: 'build', build: 'old' })).build).toBe('old')
  })
})

describe('the file of choices and this window’s copy', () => {
  let file: string | null
  let locked: boolean
  let isFull: boolean
  const saved = (): Record<string, unknown> => JSON.parse(file ?? 'null')

  beforeEach(() => {
    localStorage.clear()
    file = null
    locked = false
    isFull = false
    vi.stubGlobal('api', {
      app: { getFloatingTerminalCwd: async () => 'C:/data' },
      fs: {
        readFile: async () => {
          if (locked) {
            throw new Error('EPERM: operation not permitted, open')
          }
          if (file === null) {
            throw new Error('ENOENT')
          }
          return { content: file }
        },
        writeFile: async ({ content }: { content: string }) => {
          if (isFull) {
            throw new Error('ENOSPC: no space left on device, write')
          }
          file = content
        }
      }
    })
    usePoe2Preferences.setState(parsePreferences(null))
  })

  it('keeps what the person wrote about themself in the file only', async () => {
    updatePreferences({ nickname: 'Someone', agentName: 'Brasa', aboutMe: 'words', forgets: 2 })
    await savePreferences()
    const copy = Object.values({ ...localStorage }).join()
    expect(copy).toContain('"forgets":2')
    expect(copy).not.toMatch(/Someone|Brasa|words/)
    expect(saved()).toMatchObject({ nickname: 'Someone', aboutMe: 'words' })
    usePoe2Preferences.setState(parsePreferences(copy))
    // Something saved while the file is still being read must not empty the profile in it.
    const loading = loadPreferences()
    const saving = savePreferences()
    await Promise.all([loading, saving])
    expect(saved()).toMatchObject({ nickname: 'Someone', aboutMe: 'words' })
  })

  it('reads the file before anything is saved over it, also when a saving comes first', async () => {
    file = JSON.stringify({ nickname: 'Zeca', aboutMe: 'words' })
    vi.resetModules()
    const store: typeof Store = await import('./preferences-store')
    store.updatePreferences({ language: 'en' })
    await store.savePreferences()
    expect(saved()).toMatchObject({ nickname: 'Zeca', aboutMe: 'words', language: 'en' })
  })

  it('still knows what was forgotten when the file is damaged', async () => {
    updatePreferences({ forgets: 2, chats: { now: 'pt|safe|none|forgot-2' } })
    await savePreferences()
    file = file!.slice(0, 40)
    await loadPreferences()
    await savePreferences()
    expect(saved()).toMatchObject({ forgets: 2, chats: { now: 'pt|safe|none|forgot-2' } })
  })

  describe('that is there and does not open', () => {
    const before = { nickname: 'Zeca', forgets: 2, spoilers: true, chats: { old: 'a' } }
    beforeEach(() => {
      vi.useFakeTimers()
      vi.spyOn(console, 'error').mockImplementation(() => {})
      file = JSON.stringify(before)
      locked = true
    })
    afterEach(async () => {
      locked = false
      await vi.advanceTimersByTimeAsync(10_000)
      vi.useRealTimers()
    })
    const done = async <T>(work: Promise<T>): Promise<T> => {
      await vi.advanceTimersByTimeAsync(3000)
      return work
    }

    it('is tried again, and then read', async () => {
      setTimeout(() => (locked = false), 300)
      expect(await done(loadPreferences())).toBe(true)
      expect(usePoe2Preferences.getState()).toMatchObject(before)
    })

    it('is never written over', async () => {
      expect(await done(loadPreferences())).toBe(false)
      updatePreferences({ language: 'en' })
      await expect(done(savePreferences().catch(() => 'refused'))).resolves.toBe('refused')
      expect(saved()).toEqual(before)
    })

    it('shows up by itself when it opens later', async () => {
      await done(loadPreferences())
      locked = false
      await vi.advanceTimersByTimeAsync(5000)
      expect(usePoe2Preferences.getState()).toMatchObject(before)
    })

    it('gets the only change made meanwhile by itself, with nothing else changed after', async () => {
      const loading = loadPreferences()
      await vi.advanceTimersByTimeAsync(10)
      updatePreferences({ panelHidden: true })
      expect(await done(loading)).toBe(false)
      await vi.advanceTimersByTimeAsync(3000)
      locked = false
      await vi.advanceTimersByTimeAsync(10_000)
      expect(saved()).toMatchObject({ ...before, panelHidden: true })
    })

    it('gets a change whose saving failed', async () => {
      locked = false
      await done(loadPreferences())
      isFull = true
      updatePreferences({ language: 'en' })
      await vi.advanceTimersByTimeAsync(1000)
      expect(saved()).toEqual(before)
      isFull = false
      await vi.advanceTimersByTimeAsync(5000)
      expect(saved()).toMatchObject({ nickname: 'Zeca', language: 'en' })
    })

    it('gets what changed meanwhile once it opens', async () => {
      await done(loadPreferences())
      const { forgets } = usePoe2Preferences.getState()
      updatePreferences({ language: 'en', forgets: forgets + 1, chats: { now: 'b' } })
      await vi.advanceTimersByTimeAsync(1000)
      locked = false
      await done(savePreferences())
      expect(saved()).toMatchObject({
        nickname: 'Zeca',
        spoilers: true,
        language: 'en',
        forgets: 3,
        chats: { old: 'a', now: 'b' }
      })
    })
  })

  it('takes every conversation for a forgotten one when nothing is left to tell', async () => {
    file = ''
    await loadPreferences()
    await savePreferences()
    expect(saved().forgets).toBe(1)
  })
})
