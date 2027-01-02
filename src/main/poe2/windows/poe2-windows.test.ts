import { beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { WindowsReport } from '../../../shared/poe2/windows/glance'
import { NO_ACCOUNT, type QuestionOrigin } from '../../../shared/poe2/windows/question'
import type { WindowRect } from '../../window/presentation/window-bounds-validation'
import { CURRENT_TRADE_LEAGUE } from '../../../shared/poe2/trade'
import { placeWithinReach } from './window-place'

const MONITOR = { x: 0, y: 0, width: 1920, height: 1040 }
const RIGHT = { x: 1920, y: 0, width: 1280, height: 984 }

const mocks = vi.hoisted(() => ({
  areas: [] as WindowRect[],
  screenTold: new Map<string, () => void>(),
  isGameInFront: false,
  gamePlace: null as WindowRect | null,
  hidesOthers: false,
  cursor: { x: 300, y: 400 },
  over: null as null | { options: object; passes: boolean; page: object },
  panel: null as null | {
    options: object
    passes: boolean
    page: object
    send: ReturnType<typeof vi.fn>
  }
}))

vi.mock('electron', () => ({
  app: { getPath: () => '' },
  globalShortcut: { register: () => true, unregister: () => {} },
  screen: {
    getAllDisplays: () => mocks.areas.map((workArea) => ({ workArea })),
    getCursorScreenPoint: () => mocks.cursor,
    // At 150%.
    screenToDipRect: (_window: null, rect: WindowRect) => ({
      x: rect.x / 1.5,
      y: rect.y / 1.5,
      width: rect.width / 1.5,
      height: rect.height / 1.5
    }),
    getDisplayMatching: () => ({
      bounds: { x: 0, y: 0, width: 1920, height: 1080 },
      workArea: mocks.areas[0]
    }),
    getDisplayNearestPoint: () => ({ bounds: mocks.areas[0], workArea: mocks.areas[0] }),
    getPrimaryDisplay: () => ({ workArea: mocks.areas[0] }),
    on: (name: string, tell: () => void) => mocks.screenTold.set(name, tell)
  }
}))
vi.mock('../../ipc/ui', () => ({
  getTrustedUIRendererWindow: () => null,
  sendToTrustedUIRenderer: vi.fn()
}))
vi.mock('./game-window', () => ({
  createGameWindow: () => ({
    find: async () =>
      mocks.isGameInFront
        ? { window: 1, place: mocks.gamePlace, hidesOthers: mocks.hidesOthers }
        : null,
    isFront: () => mocks.isGameInFront
  })
}))
vi.mock('./kept-question', () => ({
  keepQuestion: async () => true,
  readKeptQuestion: async () => null
}))
vi.mock('./windows-store', async () => {
  const { DEFAULT_OVER } = await import('../../../shared/poe2/windows/windows-state')
  const { DEFAULT_PANEL } = await import('../../../shared/poe2/windows/panel')
  const { DEFAULT_WHOLE } = await import('../../../shared/poe2/windows/whole')
  let saved = {
    over: DEFAULT_OVER,
    panel: DEFAULT_PANEL,
    panelPlace: null,
    whole: DEFAULT_WHOLE,
    hiddenToldAt: null as number | null,
    language: 'pt',
    secondBounds: null,
    secondMaximized: false,
    secondChat: false
  }
  return {
    loadSavedWindows: async () => {},
    savedWindows: () => saved,
    saveWindows: (patch: Partial<typeof saved>) => void (saved = { ...saved, ...patch })
  }
})
vi.mock('./glance-window', () => ({
  rememberPlace: () => {},
  showApp: () => {},
  createGlanceWindow: (kind: string, options: WindowRect) => {
    const { x, y, width, height } = options
    const send = vi.fn()
    const page = { send, on: () => {} }
    const made = { options, passes: false, page, send }
    mocks[kind === 'over' ? 'over' : 'panel'] = made
    return {
      webContents: page,
      on: () => {},
      once: (_name: string, act: () => void) => void setTimeout(act, 0),
      isDestroyed: () => false,
      isMinimized: () => false,
      isVisible: () => true,
      showInactive: () => {},
      destroy: () => {},
      setBounds: () => {},
      getBounds: () => ({ x, y, width, height }),
      setAlwaysOnTop: () => {},
      setIgnoreMouseEvents: (passes: boolean) => void (made.passes = passes)
    }
  }
}))

const windows = await import('./poe2-windows')
const { forgetWindowQuestion, questionDesk } = await import('./window-question')
const { sendToTrustedUIRenderer } = await import('../../ipc/ui')

const report = (chat: string, origin: QuestionOrigin | null = null): WindowsReport => ({
  shown: {
    language: 'pt',
    agent: { name: 'Path of Newbie', face: 'newbie' },
    playing: null,
    chat: { status: 'idle', id: chat, title: null, question: null, answer: null, problem: null },
    nextStep: null,
    build: null
  },
  place: { chat, ai: 'claude', account: 'secret-account' },
  origin,
  birth: null,
  signIns: 0
})

beforeEach(() => {
  mocks.areas = [MONITOR]
  windows.startPoe2Windows()
  windows.showInPoe2Windows(report('chat-one'))
  windows.actOnGlance('second', { name: 'second-chat', value: true })
})

it('tells the app while there are unsent words, so that they can be forgotten', async () => {
  const { id } = windows.glanceView().question
  const told = vi.mocked(sendToTrustedUIRenderer)
  told.mockClear()
  windows.actOnGlance('second', { name: 'draft', id, text: 'About me' })
  windows.actOnGlance('second', { name: 'draft', id, text: 'About me and' })
  expect(told).toHaveBeenCalledOnce()
  expect(windows.poe2WindowsState().unsent).toBe(true)
  expect(await forgetWindowQuestion()).toBe(true)
  expect(told).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ unsent: false })
  )
})

it('leaves alone a window whose bar is within reach, and shrinks one larger than the screen', () => {
  const half = { x: -200, y: 700, width: 380, height: 500 }
  expect(placeWithinReach(half, [MONITOR, RIGHT])).toEqual(half)
  const onRight = { x: 2000, y: 10, width: 400, height: 400 }
  expect(placeWithinReach(onRight, [MONITOR, RIGHT])).toEqual(onRight)
  expect(placeWithinReach({ x: 0, y: 0, width: 4000, height: 3000 }, [MONITOR])).toEqual(MONITOR)
})

it('tells a window opened later what became of the question', () => {
  const { id } = windows.glanceView().question
  windows.actOnGlance('second', { name: 'draft', id, text: 'Question X' })
  questionDesk.ask({ id, text: 'Question X', chat: 'chat-one' })
  questionDesk.settle(id, 'sent')
  expect(windows.glanceView().question).toMatchObject({ text: '', state: null })
})

it('says where a kept question came from, and has the app open that conversation', async () => {
  await forgetWindowQuestion()
  const { id } = windows.glanceView().question
  windows.actOnGlance('second', { name: 'draft', id, text: 'Question X' })
  expect(windows.glanceView().question.elsewhere).toBeNull()
  expect(windows.poe2WindowsState().unsentFrom).toBe('chat-one')

  windows.showInPoe2Windows(report('chat-two', { id: 'chat-one', title: 'Anel', is: 'open' }))
  const view = windows.glanceView()
  expect(view.question.elsewhere).toEqual({ is: 'open', title: 'Anel', ai: 'claude' })
  expect(JSON.stringify(view)).not.toContain('secret-account')

  const told = vi.mocked(sendToTrustedUIRenderer)
  told.mockClear()
  expect(() => windows.actOnGlance('panel', { name: 'open-origin', id })).toThrow('only shows')
  windows.actOnGlance('second', { name: 'open-origin', id: 'another-one' })
  expect(told).not.toHaveBeenCalled()
  windows.actOnGlance('second', { name: 'open-origin', id })
  expect(told).toHaveBeenCalledExactlyOnceWith('poe2Windows:openChat', 'chat-one')
})

it('stops asking to sign in when the app says that somebody did', async () => {
  await forgetWindowQuestion()
  const { id } = windows.glanceView().question
  const state = () => windows.glanceView().question.state
  const now = (account: string, signIns: number | null, ai = 'claude'): void =>
    windows.showInPoe2Windows({
      ...report('chat-one'),
      place: { chat: 'chat-one', ai, account },
      signIns
    })
  const fail = (): void => {
    questionDesk.ask({ id, text: 'Question X', chat: 'chat-one' })
    questionDesk.settle(id, 'ai-sign-in')
  }
  windows.actOnGlance('second', { name: 'draft', id, text: 'Question X' })
  now(NO_ACCOUNT, null)
  questionDesk.ask({ id, text: 'Question X', chat: 'chat-one', here: true })
  now(NO_ACCOUNT, null)
  expect(state()).toBe('ai-sign-in')
  now('secret-account', 0)
  expect(state()).toBeNull()

  // The same person again, over a login that was no longer good.
  fail()
  now('secret-account', 0)
  now('of-another-ai', 0, 'chatgpt')
  now('secret-account', 0)
  expect(state()).toBe('ai-sign-in')
  now('secret-account', 1)
  expect(state()).toBeNull()
  fail()
  now('secret-account', null)
  expect(state()).toBe('ai-sign-in')
  now('secret-account', 1)
  expect(state()).toBeNull()
  expect(windows.glanceView().question.text).toBe('Question X')
})

it('says at once that it is not known, when the page starts over with a question on its way', async () => {
  await forgetWindowQuestion()
  const { id } = windows.glanceView().question
  windows.actOnGlance('second', { name: 'draft', id, text: 'Question X' })
  questionDesk.ask({ id, text: 'Question X', chat: 'chat-one' })
  expect(windows.glanceView().question.state).toBe('sending')
  windows.startPoe2Windows()
  expect(windows.glanceView().question.state).toBe('unsure')
})

const CARD: CopiedItemCard = {
  id: 'item-1',
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  text: 'Item Class: Rings',
  missed: [],
  result: null
}

it('keeps the copied item for the second screen', () => {
  windows.showCopiedItem(CARD)
  expect(windows.glanceView()).toMatchObject({ copied: CARD, lastCopied: CARD })
  windows.showCopiedItem(null)
  expect(windows.glanceView()).toMatchObject({ copied: null, lastCopied: CARD })
})

it('lets the second screen ask only while it shows the conversation, and the panel never', () => {
  expect(windows.mayAsk('panel')).toBe(false)
  windows.actOnGlance('second', { name: 'second-chat', value: false })
  expect(windows.mayAsk('second')).toBe(false)
  // The panel has no say in it.
  expect(() => windows.actOnGlance('panel', { name: 'second-chat', value: true })).toThrow('only')
  expect(windows.mayAsk('second')).toBe(false)
  windows.actOnGlance('second', { name: 'second-chat', value: true })
  expect(windows.mayAsk('second')).toBe(true)
})

it('over the game, the window takes no keyboard nor click, is told only the item, and asks nothing', async () => {
  const { id } = windows.glanceView().question
  windows.actOnGlance('second', { name: 'draft', id, text: 'About me' })
  mocks.isGameInFront = true
  windows.showCopiedItem({ id: 'copy-over', result: null } as CopiedItemCard)
  await vi.waitFor(() => expect(mocks.over).not.toBeNull())
  expect(mocks.over).toMatchObject({ passes: true, options: { focusable: false } })
  expect(windows.glanceWindowOf(mocks.over!.page as never)).toBe('over')

  const view = windows.viewOf('over')
  expect(view).toMatchObject({ copied: { id: 'copy-over' }, snapshot: null, lastCopied: null })
  expect(JSON.stringify(view)).not.toContain('About me')
  expect(JSON.stringify(view)).not.toContain('chat-one')
  expect(windows.mayAsk('over')).toBe(false)
  expect(() => windows.actOnGlance('over', { name: 'open-app' })).toThrow('only shows')

  windows.changePoe2Windows({ name: 'over', value: false })
  expect(windows.glanceWindowOf(mocks.over!.page as never)).toBeNull()
  mocks.isGameInFront = false
})

it('over a game that covers the taskbar, stays beside an item at the foot of the screen', async () => {
  mocks.over = null
  mocks.isGameInFront = true
  mocks.gamePlace = { x: 0, y: 0, width: 2880, height: 1620 }
  mocks.cursor = { x: 1500, y: 1070 }
  windows.changePoe2Windows({ name: 'over', value: true })
  windows.showCopiedItem({ id: 'copy-foot', result: null } as CopiedItemCard)
  await vi.waitFor(() => expect(mocks.over).not.toBeNull())
  expect(mocks.over!.options).toMatchObject({ x: 1500 - 28 - 400, y: 1080 - 8 - 552 })
})

it('says once a day that the game hides the answer, until it is closed or no longer true', async () => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 0, 10, 20))
  const told = vi.mocked(sendToTrustedUIRenderer)
  const isTold = (): boolean => windows.poe2WindowsState().overHidden
  let copies = 0
  const copy = async (hidesOthers: boolean): Promise<boolean> => {
    mocks.hidesOthers = hidesOthers
    copies += 1
    windows.showCopiedItem({ id: `hidden-${copies}`, result: null } as CopiedItemCard)
    await new Promise((resolve) => setTimeout(resolve, 0))
    return isTold()
  }
  mocks.isGameInFront = true
  windows.changePoe2Windows({ name: 'over', value: true })
  expect(await copy(false)).toBe(false)
  told.mockClear()
  expect(await copy(true)).toBe(true)
  expect(told).toHaveBeenCalledExactlyOnceWith(
    'poe2Windows:changed',
    expect.objectContaining({ overHidden: true })
  )
  // The same one stays for the next items, until the person reads it.
  expect(await copy(true)).toBe(true)
  windows.changePoe2Windows({ name: 'overHidden', value: false })
  expect(isTold()).toBe(false)
  expect(await copy(true)).toBe(false)
  now.mockReturnValue(Date.UTC(2026, 0, 11, 19))
  expect(await copy(true)).toBe(false)
  now.mockReturnValue(Date.UTC(2026, 0, 11, 21))
  expect(await copy(true)).toBe(true)
  // The person changed the mode of the game: it goes away by itself.
  expect(await copy(false)).toBe(false)
  // The clock went back.
  now.mockReturnValue(Date.UTC(2026, 0, 1, 12))
  expect(await copy(true)).toBe(true)
  windows.changePoe2Windows({ name: 'over', value: false })
  expect(isTold()).toBe(false)
  now.mockRestore()
  mocks.hidesOthers = false
  mocks.isGameInFront = false
})

it('a copy searches for who chose either of the two that search, and not for who has the card', async () => {
  const { changePoe2Windows, copyOpensWhole } = await import('./poe2-windows')
  const said = (['card', 'column', 'whole'] as const).map((value) => {
    changePoe2Windows({ name: 'copyOpens', value })
    return copyOpensWhole()
  })
  expect(said).toEqual([false, true, true])
  changePoe2Windows({ name: 'copyOpens', value: 'card' })
})

it('the panel has the mouse and never the keyboard, no place in Alt+Tab, and knows nothing of the talk', async () => {
  const { overTheGame } = await import('./over-window')
  const { id } = windows.glanceView().question
  windows.actOnGlance('second', { name: 'draft', id, text: 'About me' })
  mocks.isGameInFront = true
  const over = overTheGame({
    view: windows.glanceView,
    tellApp: () => {},
    followShortcut: () => {}
  })
  over.panel.press()
  await vi.waitFor(() => expect(mocks.panel).not.toBeNull())
  const { options, passes, page } = mocks.panel!
  expect(options).toMatchObject({ focusable: false, skipTaskbar: true, type: 'toolbar' })
  expect(passes).toBe(false)
  expect(over.panel.isPage(page as never)).toBe(true)

  // What the app said before it opened may be of another character.
  expect(over.panel.view().snapshot).toBeNull()
  over.panel.fed(false)
  expect(over.panel.view().snapshot).toBeNull()
  over.panel.fed(true)
  expect(over.panel.view().snapshot).not.toBeNull()
  expect(JSON.stringify(over.panel.view())).not.toContain('About me')
  over.close()
  mocks.isGameInFront = false
})

it('a new price is told to the panel while it is open, and to nobody once it closes', async () => {
  const { overTheGame } = await import('./over-window')
  const { panelSources } = await import('./panel-sources')
  const file = { is: 'ready', at: 5, rates: {} } as never
  const prices = vi.fn(() => file)
  panelSources.feed({ prices })
  mocks.isGameInFront = true
  mocks.panel = null
  const over = overTheGame({
    view: windows.glanceView,
    tellApp: () => {},
    followShortcut: () => {}
  })
  panelSources.changed()
  expect(prices).not.toHaveBeenCalled()
  over.panel.press()
  await vi.waitFor(() => expect(mocks.panel?.send).toHaveBeenCalledTimes(1))
  const { send } = mocks.panel!
  panelSources.changed()
  expect(send).toHaveBeenCalledTimes(2)
  over.close()
  prices.mockClear()
  panelSources.changed()
  expect(send).toHaveBeenCalledTimes(2)
  expect(prices).not.toHaveBeenCalled()
  panelSources.feed({ prices: () => ({ is: 'off' }) })
  mocks.isGameInFront = false
})

it('the hour of the rates moves by itself in the panel left open, with the file of the next hour', async () => {
  const { overTheGame } = await import('./over-window')
  const { panelSources } = await import('./panel-sources')
  const { createPriceDesk, FIRST_LOOK_MS, ASK_EVERY_MS } = await import('../prices/price-desk')
  const START = Date.parse('2030-01-01T12:00:00.000Z')
  const file = (at: number, divine: number): string =>
    JSON.stringify({
      formato: 1,
      liga: CURRENT_TRADE_LEAGUE,
      coletadoEm: new Date(at).toISOString(),
      cambio: { exalted: 1, chaos: 12, divine },
      itens: [{ nome: 'Pretend Edge', base: 'Pretend Axe', valor: 3, moeda: 'divine' }]
    })
  const files = [file(START, 240), file(START + ASK_EVERY_MS, 252)]
  mocks.isGameInFront = true
  mocks.panel = null
  const over = overTheGame({
    view: windows.glanceView,
    tellApp: () => {},
    followShortcut: () => {}
  })
  over.panel.press()
  await vi.waitFor(() => expect(mocks.panel?.send).toHaveBeenCalledTimes(1))
  vi.useFakeTimers({ now: START })
  const fetchFile = vi.fn(async () => files.shift()!)
  const desk = createPriceDesk({
    fetchFile,
    remember: async () => ({ askedAt: null, file: null }),
    save: async () => {},
    changed: panelSources.changed
  })
  panelSources.feed({ prices: desk.now })
  const told = (): unknown => mocks.panel!.send.mock.lastCall!.at(-1).panel.rates
  desk.start()
  await vi.advanceTimersByTimeAsync(FIRST_LOOK_MS)
  expect(told()).toEqual({ divine: 240, chaos: 12, at: START })
  await vi.advanceTimersByTimeAsync(ASK_EVERY_MS + 60_000)
  expect(told()).toEqual({ divine: 252, chaos: 12, at: START + ASK_EVERY_MS })
  expect(fetchFile).toHaveBeenCalledTimes(2)
  desk.stop()
  over.close()
  vi.useRealTimers()
  panelSources.feed({ prices: () => ({ is: 'off' }) })
  mocks.isGameInFront = false
})
