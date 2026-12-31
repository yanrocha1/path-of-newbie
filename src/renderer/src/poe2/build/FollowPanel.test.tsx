// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build, Poe2BuildItem } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { FollowNews, FollowState } from '../../../../shared/poe2/followed-build'
import { pt } from '../i18n/pt'
import { NO_PIECES } from '../../../../shared/poe2/live'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePlans } from '../plan/plan-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { NoticeShown } from '../shell/notice-shown'
import { useSwaps, type ShownSwap } from '../swap/swap-store'
import { useBuild } from './current-build'
import { useFollowed } from './followed-build'
import { useKeptBuilds } from './kept-builds'

const chat = vi.hoisted(() => ({ answering: false }))
vi.mock('../windows/shown-chat', () => ({ useIsAnswering: () => chat.answering }))
vi.mock('@/store', () => ({ useAppStore: { getState: () => ({}) } }))

const { FollowPanel } = await import('./FollowPanel')
const { FollowedBuild } = await import('./FollowedBuild')
const { FollowSetting } = await import('../settings/FollowSetting')

const STILL: FollowState = {
  on: true,
  file: 'Mine.xml',
  readAt: '2026-01-01T10:00:00.000Z',
  trouble: null,
  news: null,
  notFollowed: null,
  differs: false
}
const RING = { id: 'ring', out: ['Old Loop'], in: ['New Loop'] }
const news = (
  id: string,
  missing = [] as (typeof RING)[],
  more: Partial<FollowNews> = {}
): FollowState => ({
  ...STILL,
  news: {
    id,
    missing,
    ask: missing.length > 0 ? 'swaps' : null,
    isBack: false,
    isOther: false,
    ...more
  }
})

let tell: (state: FollowState) => void
const api = {
  get: vi.fn(async () => STILL),
  setOn: vi.fn(async (on: boolean) => ({ ...STILL, on })),
  readNow: vi.fn(async () => STILL),
  take: vi.fn(async (_id: string): Promise<string> => 'done'),
  keep: vi.fn(async () => {}),
  onChanged: (callback: typeof tell) => {
    tell = callback
    return () => {}
  }
}

const beltOf = (name: string): Poe2BuildItem => ({
  id: name,
  name,
  base: 'Rawhide Belt',
  rarity: 'RARE',
  itemLevel: null,
  levelReq: null,
  quality: null,
  corrupted: false,
  enchantLines: [],
  runeLines: [],
  implicitLines: [],
  explicitLines: [],
  lines: []
})
const saved = (belt: string): Poe2Build => ({
  schemaVersion: 1,
  source: { kind: 'file', importedAt: '2026-01-01T09:00:00.000Z', fileName: 'Mine.xml' },
  character: {
    className: 'Witch',
    ascendancy: '',
    level: 10,
    mainSocketGroup: 1,
    targetVersion: '0_1'
  },
  sets: {
    items: [
      {
        id: '1',
        title: '',
        weaponSet: 1,
        slots: { Belt: beltOf(belt) },
        jewelSockets: {},
        runes: {}
      }
    ],
    activeItemSetId: '1',
    skills: [],
    activeSkillSetId: '1',
    trees: [],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
})

const App = (): React.JSX.Element => (
  <>
    <FollowedBuild />
    <FollowPanel />
  </>
)
const pass = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const say = (state: FollowState): Promise<void> =>
  act(async () => {
    tell(state)
  })
const words = (key: keyof typeof pt): string => pt[key].replace('{file}', 'Mine.xml')

beforeEach(async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  Object.values(api).forEach((one) => 'mockClear' in one && one.mockClear())
  Object.assign(chat, { answering: false })
  localStorage.clear()
  Object.assign(window, {
    api: {
      poe2Follow: api,
      poe2Build: { getCurrent: async () => null },
      app: { getFloatingTerminalCwd: async () => '/fake' },
      fs: {
        readFile: async () => {
          throw new Error('ENOENT')
        },
        writeFile: async () => {}
      }
    }
  })
  useFollowed.setState({
    state: null,
    updated: null,
    closed: null,
    busy: false,
    failed: false,
    isFull: false,
    isFullClosed: false
  })
  useBuild.setState({ build: null, loaded: true, reading: false })
  usePoe2Preferences.setState({ character: 'build', build: 'one', language: 'pt' })
  usePlans.setState({}, true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
/** `getCurrent` answers null here, which leaves no build: the panel is about one. */
const again = (): void => usePoe2Preferences.setState({ character: 'build' })

it('takes a saved build by itself, says it once, and the line leaves', async () => {
  render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(500)
  expect(api.take).toHaveBeenCalledExactlyOnceWith('n1')
  await say(STILL)
  act(again)
  expect(screen.getByText(pt.followUpdated)).toBeTruthy()
  await pass(13_000)
  expect(screen.queryByText(pt.followUpdated)).toBeNull()
})

it('keeps the line until the person is back in the app', async () => {
  vi.mocked(document.hasFocus).mockReturnValue(false)
  render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(500)
  await say(STILL)
  act(again)
  await pass(600_000)
  expect(screen.getByText(pt.followUpdated)).toBeTruthy()
  act(() => void dispatchEvent(new Event('focus')))
  await pass(13_000)
  expect(screen.queryByText(pt.followUpdated)).toBeNull()
})

it('waits for the answer being written, and for the next one in line', async () => {
  chat.answering = true
  const { rerender } = render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(5000)
  expect(api.take).not.toHaveBeenCalled()
  expect(screen.getByText(pt.followWaits)).toBeTruthy()
  chat.answering = false
  rerender(<App />)
  await pass(100)
  chat.answering = true
  rerender(<App />)
  await pass(5000)
  expect(api.take).not.toHaveBeenCalled()
  // Saved again meanwhile: only the last one comes in.
  await say(news('n2'))
  chat.answering = false
  rerender(<App />)
  await pass(500)
  expect(api.take).toHaveBeenCalledExactlyOnceWith('n2')
})

it('says that the plan was of the build before', async () => {
  usePlans.setState({
    p: { state: { status: 'working', stage: 'searching', since: 0 }, problem: null, busy: null }
  })
  render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(500)
  await say(STILL)
  act(again)
  expect(screen.getByText(pt.followPlanWasOld, { exact: false })).toBeTruthy()
})

it('keeps what the person wears when the build is saved again with another piece there', async () => {
  const before = saved('Old Belt')
  const after = saved('New Belt')
  const takeOff = vi.fn(async () => ({ worn: [], canUndo: true }))
  Object.assign(window.api, {
    poe2Live: { takeOff },
    poe2Build: { getCurrent: async () => after }
  })
  const worn = (['Belt', 'Amulet'] as const).map((slot) => ({
    slot,
    name: null,
    base: null,
    kind: null,
    rarity: 'rare' as const
  }))
  useOwnPieces.setState({ pieces: { ...NO_PIECES, worn, canUndo: true } })
  useBuild.setState({ build: before, selection: savedSelection(before), loaded: true })
  render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(500)
  expect(useBuild.getState().build).toBe(after)
  expect(takeOff).not.toHaveBeenCalled()
  expect(useOwnPieces.getState().pieces.worn).toEqual(worn)
})

it('never takes a build without the accepted swaps by itself', async () => {
  render(<App />)
  await pass(0)
  await say(news('n1', [RING]))
  await pass(5000)
  expect(api.take).not.toHaveBeenCalled()
  expect(screen.getByText('Old Loop')).toBeTruthy()
  expect(screen.getByText('New Loop')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: pt.followKeep }))
  expect(api.keep).toHaveBeenCalledExactlyOnceWith('n1')
  fireEvent.click(screen.getByRole('button', { name: pt.followTake }))
  await pass(0)
  expect(api.take).toHaveBeenCalledExactlyOnceWith('n1')
})

it('tells the accepted cards that the build came again, with or without their swap', async () => {
  const answer = { status: 'accepted' } as ShownSwap['answer']
  const card: ShownSwap = { answer, problem: null, busy: null }
  useSwaps.setState({ ring: card, bow: card, asked: { ...card, answer: null } }, true)
  render(<App />)
  await pass(0)
  await say(news('n1', [RING]))
  fireEvent.click(screen.getByRole('button', { name: pt.followTake }))
  await pass(0)
  const { ring, bow, asked } = useSwaps.getState()
  expect([ring?.later, bow?.later, asked?.later]).toEqual(['gone', 'saved', undefined])
})

it('takes its notice away when the build comes from somewhere else', async () => {
  render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(500)
  await say(STILL)
  act(again)
  expect(screen.getByText(pt.followUpdated)).toBeTruthy()
  await say({ ...STILL, file: null })
  expect(screen.queryByText(pt.followUpdated)).toBeNull()
})

it.each([
  ['undone', 'followChooseUndone'],
  ['unknown', 'followChooseUnknown']
] as const)('asks, without a list of swaps, when it is %s', async (ask, key) => {
  render(<App />)
  await pass(0)
  await say(news('n1', [], { ask }))
  await pass(5000)
  expect(api.take).not.toHaveBeenCalled()
  expect(screen.getByText(words(key))).toBeTruthy()
  expect(screen.getByText(pt.followTakeWhole)).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()
})

it('says that another build came beside, and gives the way back until it is closed', async () => {
  const [mine, titan] = [saved('Old Belt'), saved('New Belt')]
  const other = { ...titan, source: { ...titan.source, importedAt: '2026-01-02T09:00:00.000Z' } }
  const useKept = vi.fn(async () => ({ ok: true, build: mine }))
  Object.assign(window.api, {
    poe2Build: { getCurrent: async () => other, useKept, keepStage: async () => {} }
  })
  const kept = (current: string) =>
    ['old', 'new'].map((id) => ({
      id,
      name: id,
      label: id === 'old' ? 'Minha' : '',
      current: id === current,
      stage: null,
      owner: { exact: [] }
    })) as never
  useKeptBuilds.setState({ kept: kept('old') })
  useBuild.setState({ build: mine, selection: savedSelection(mine), loaded: true })
  render(<App />)
  await pass(0)
  await say(news('n1', [], { isOther: true }))
  await pass(500)
  act(() => useKeptBuilds.setState({ kept: kept('new') }))
  await say(STILL)
  await pass(600_000)
  // Saved again as itself, the way back is still to the one before.
  await say(news('n2'))
  await pass(500)
  await say(STILL)
  // A trouble in front of it is closed alone.
  await say({ ...STILL, trouble: 'gone' })
  fireEvent.click(screen.getByRole('button', { name: pt.followClose }))
  expect(screen.getByText(/ficou guardada inteira/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Voltar para Minha' }))
  await pass(0)
  expect(useKept).toHaveBeenCalledExactlyOnceWith('old')
  expect(useBuild.getState().build).toBe(mine)
  expect(screen.queryByText(/ficou guardada inteira/)).toBeNull()
})

it('says that the file seems to have another build when it asks', async () => {
  render(<App />)
  await pass(0)
  await say(news('n1', [RING], { isOther: true }))
  expect(screen.getByText(words('followChooseOther'))).toBeTruthy()
  expect(screen.getByText(pt.followTakeBeside)).toBeTruthy()
})

it('closes that the list is full, and says it again at the next saving', async () => {
  api.take.mockResolvedValueOnce('no-room').mockResolvedValueOnce('no-room')
  render(<App />)
  await pass(0)
  await say(news('n1', [], { isOther: true }))
  await pass(500)
  act(again)
  expect(screen.getByText(words('followNoRoom'))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: pt.followClose }))
  await pass(5000)
  act(again)
  expect(screen.queryByText(words('followNoRoom'))).toBeNull()
  expect(api.take).toHaveBeenCalledOnce()
  await say(news('n2', [], { isOther: true }))
  await pass(500)
  act(again)
  expect(screen.getByText(words('followNoRoom'))).toBeTruthy()
})

it('says that a swap undone here came back', async () => {
  render(<App />)
  await pass(0)
  await say(news('n1', [], { isBack: true }))
  await pass(500)
  await say(STILL)
  act(again)
  expect(screen.getByText(pt.followIsBack, { exact: false })).toBeTruthy()
})

it('says in the settings that the file is different, and takes it when asked', async () => {
  render(<FollowSetting />)
  act(() => useFollowed.setState({ state: { ...STILL, differs: true } }))
  expect(screen.getByText(pt.setFollowDiffers)).toBeTruthy()
  api.readNow.mockResolvedValueOnce(news('n1', [RING]))
  fireEvent.click(screen.getByRole('button', { name: pt.followTake }))
  await pass(0)
  expect(api.take).toHaveBeenCalledExactlyOnceWith('n1')
})

it.each([
  ['place', 'setFollowPlace'],
  ['dropped', 'setFollowDropped'],
  ['planner', 'setFollowPlanner']
] as const)('says in the settings why a file is not followed: %s', (notFollowed, key) => {
  useFollowed.setState({ state: { ...STILL, file: null, notFollowed } })
  render(<FollowSetting />)
  expect(screen.getByText(pt[key])).toBeTruthy()
})

it('lets the file be chosen only after the answer', async () => {
  chat.answering = true
  render(<App />)
  await pass(0)
  await say(news('n1', [RING]))
  const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
  expect(button(pt.followTake).disabled).toBe(true)
  expect(button(pt.followKeep).disabled).toBe(false)
  expect(screen.getByText(pt.followChooseLater)).toBeTruthy()
})

it.each([
  ['gone', 'followGone'],
  ['unreadable', 'followUnreadable'],
  ['damaged', 'followDamaged']
] as const)(
  'says in one sentence that the file is %s, until it is closed',
  async (trouble, key) => {
    const { unmount } = render(<App />)
    await pass(0)
    await pass(0)
    await say({ ...STILL, trouble })
    expect(screen.getByText(words(key))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: pt.followClose }))
    expect(screen.queryByText(words(key))).toBeNull()
    // Not again each time the app opens, but again when it happens again.
    unmount()
    useFollowed.setState({ state: null })
    render(<App />)
    await pass(0)
    await pass(0)
    await say({ ...STILL, trouble })
    expect(screen.queryByText(words(key))).toBeNull()
    await say({ ...STILL, readAt: '2026-01-01T11:00:00.000Z' })
    await say({ ...STILL, trouble })
    expect(screen.getByText(words(key))).toBeTruthy()
  }
)

it('stops and offers to try again when this PC did not keep it', async () => {
  api.take.mockResolvedValueOnce('not-saved')
  render(<App />)
  await pass(0)
  await say(news('n1'))
  await pass(5000)
  act(again)
  expect(api.take).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: pt.followTryAgain }))
  await pass(0)
  expect(api.take).toHaveBeenCalledTimes(2)
})

it('counts the time of the line only while its turn on the screen lasts', async () => {
  const inLine = (shown: boolean) => (
    <NoticeShown value={shown}>
      <App />
    </NoticeShown>
  )
  const { rerender } = render(inLine(false))
  await pass(0)
  await say(news('n1'))
  await pass(500)
  await say(STILL)
  act(again)
  await pass(600_000)
  expect(screen.getByText(pt.followUpdated)).toBeTruthy()
  rerender(inLine(true))
  await pass(11_000)
  expect(screen.getByText(pt.followUpdated)).toBeTruthy()
  await pass(2000)
  expect(screen.queryByText(pt.followUpdated)).toBeNull()
})

it('is nowhere without a build of the person', async () => {
  const { rerender } = render(<App />)
  await pass(0)
  await say(news('n1', [RING]))
  expect(screen.getByText(pt.followChoose)).toBeTruthy()
  act(() => usePoe2Preferences.setState({ character: 'example' }))
  await say(news('n2'))
  rerender(<App />)
  await pass(5000)
  expect(screen.queryByText(pt.followChoose)).toBeNull()
  expect(api.take).not.toHaveBeenCalled()
})

it('is turned off in the settings, and reads now when asked', async () => {
  render(
    <>
      <App />
      <FollowSetting />
    </>
  )
  await pass(0)
  expect(screen.getByText('Mine.xml')).toBeTruthy()
  fireEvent.click(screen.getByRole('switch', { name: pt.setFollow }))
  expect(api.setOn).toHaveBeenCalledExactlyOnceWith(false)
  fireEvent.click(screen.getByRole('button', { name: pt.setFollowNow }))
  await pass(0)
  expect(screen.getByText(pt.setFollowSame)).toBeTruthy()
  api.readNow.mockResolvedValueOnce(news('n1'))
  fireEvent.click(screen.getByRole('button', { name: pt.setFollowNow }))
  await pass(500)
  await say(STILL)
  expect(screen.getByText(pt.setFollowDone)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: pt.setFollowNow }))
  await pass(0)
  expect(screen.getByText(pt.setFollowSame)).toBeTruthy()
  await say({ ...STILL, file: null })
  expect(screen.getByText(pt.setFollowNoBuild)).toBeTruthy()
})
