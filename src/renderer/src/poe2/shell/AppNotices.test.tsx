// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { create } from 'zustand'
import { NOTICE_WAITS_MS } from '../browser/PageNotices'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useWindows } from '../windows/windows-store'
import { AppNotices } from './AppNotices'
import { useShellPlace } from './shell-place'

const saying = create(() => ({
  forget: false,
  follow: false,
  live: false,
  ai: false,
  campaign: false
}))
vi.mock('../settings/UnfinishedForget', () => ({
  UnfinishedForget: () =>
    saying((now) => now.forget) ? (
      <button type="button" onClick={() => saying.setState({ forget: false })}>
        <h2>forget</h2>
      </button>
    ) : null
}))
vi.mock('../build/FollowPanel', () => ({
  FollowPanel: () => (saying((now) => now.follow) ? <p>follow</p> : null)
}))
vi.mock('../atlas/CampaignQuestion', () => ({
  CampaignQuestion: () =>
    saying((now) => now.campaign) ? (
      <button type="button" onClick={() => saying.setState({ campaign: false })}>
        <h2>campaign</h2>
      </button>
    ) : null
}))
vi.mock('../live/LiveAiNotice', () => ({
  LiveAiNotice: () => (saying((now) => now.ai) ? <p>may it know</p> : null)
}))
vi.mock('../live/LiveQuestion', () => ({
  LiveQuestion: () => (saying((now) => now.live) ? <p>which one</p> : null)
}))

let isOnline = true
const network = (next: boolean): void =>
  act(() => {
    isOnline = next
    window.dispatchEvent(new Event(next ? 'online' : 'offline'))
  })
const card = (id: string | null): void =>
  act(() =>
    useCopiedItem.setState({
      state: {
        on: true,
        broken: false,
        card: id === null ? null : { ...copiedCard({ answer: 'better' }), id }
      }
    })
  )

/** Both sides, as in the window. */
function openWindow(narrow = false): void {
  vi.stubGlobal('matchMedia', () => ({
    matches: narrow,
    addEventListener: () => {},
    removeEventListener: () => {}
  }))
  render(
    <>
      <div id="chat">
        <AppNotices side="chat" />
      </div>
      <div id="tabs">
        <AppNotices side="tabs" />
      </div>
    </>
  )
}
/** What is on the screen of one side, and the line of how many wait. */
async function seen(side: 'chat' | 'tabs'): Promise<{ shown: string[]; more: string }> {
  // The page tells of its changes a moment later.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  const place = document.getElementById(side)!
  return {
    shown: [...place.querySelectorAll('.app-notices > :not([hidden])')].map(
      (slot) => slot.textContent ?? ''
    ),
    more: place.querySelector('.more-notices span')?.textContent ?? ''
  }
}
/** Until the buttons of a notice that just came answer. By the clock the app goes by: a timer counts whole
 *  milliseconds, and may end a fraction before, when the app still drops the press. */
const readIt = (): Promise<void> =>
  act(async () => {
    const end = performance.now() + NOTICE_WAITS_MS
    for (let left = NOTICE_WAITS_MS; left > 0; left = end - performance.now()) {
      await new Promise((resolve) => setTimeout(resolve, Math.ceil(left)))
    }
  })

beforeEach(() => {
  cleanup()
  isOnline = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => isOnline)
  const never = () => () => {}
  Object.assign(window, {
    api: { poe2CopiedItem: { onChanged: never, onWanted: never, get: () => new Promise(() => {}) } }
  })
  saying.setState({ forget: false, follow: false, live: false, ai: false, campaign: false })
  useCopiedItem.setState({ state: null, seen: null })
  useWindows.setState({ state: null })
  useShellPlace.setState({ tab: 'tree', chatting: false })
  usePoe2Preferences.setState({ chatOpen: true })
})

it('says nothing with nothing to say', async () => {
  openWindow()
  expect(await seen('chat')).toEqual({ shown: [], more: '' })
  expect(await seen('tabs')).toEqual({ shown: [], more: '' })
})

it('shows one at a time, the most important first, and loses none', async () => {
  openWindow()
  // The least important is there first: the others pass in front of it.
  act(() => saying.setState({ campaign: true }))
  expect(await seen('chat')).toEqual({ shown: ['campaign'], more: '' })
  network(false)
  act(() => saying.setState({ forget: true, follow: true, live: true, ai: true }))
  card('item-1')

  const order = [
    /Doom Loop/,
    /^forget$/,
    /^follow$/,
    /^which one$/,
    /^may it know$/,
    /^campaign$/,
    /internet/i
  ]
  const leave = [
    () => card(null),
    async () => {
      await readIt()
      fireEvent.click(document.querySelector('#chat button')!)
    },
    () => act(() => saying.setState({ follow: false })),
    () => act(() => saying.setState({ live: false })),
    () => act(() => saying.setState({ ai: false })),
    () => act(() => saying.setState({ campaign: false })),
    () => network(true)
  ]
  for (const [index, words] of order.entries()) {
    const now = await seen('chat')
    expect(now.shown).toHaveLength(1)
    expect(now.shown[0]).toMatch(words)
    const left = order.length - 1 - index
    expect(now.more).toBe(left > 1 ? `Mais ${left} avisos.` : left === 1 ? 'Mais 1 aviso.' : '')
    await leave[index]()
  }
  expect(await seen('chat')).toEqual({ shown: [], more: '' })
  expect((await seen('tabs')).shown).toEqual([])
})

it('puts an item copied again before the notice being read, which comes back after it', async () => {
  openWindow()
  act(() => saying.setState({ forget: true }))
  card('item-1')
  expect((await seen('chat')).shown[0]).toMatch(/Doom Loop/)
  card(null)
  expect(await seen('chat')).toEqual({ shown: ['forget'], more: '' })
  card('item-2')
  expect((await seen('chat')).shown[0]).toMatch(/Doom Loop/)
})

it('is over the tabs when a narrow window hides the conversation, and never on both', async () => {
  openWindow(true)
  act(() => saying.setState({ forget: true, campaign: true }))
  expect(await seen('tabs')).toEqual({ shown: ['forget'], more: 'Mais 1 aviso.' })
  expect((await seen('chat')).shown).toEqual([])

  act(() => useShellPlace.setState({ chatting: true }))
  expect(await seen('chat')).toEqual({ shown: ['forget'], more: 'Mais 1 aviso.' })
  expect(await seen('tabs')).toEqual({ shown: [], more: '' })
})

it('waits over the tabs while the button tells of an item not seen yet', async () => {
  openWindow(true)
  act(() => saying.setState({ forget: true, campaign: true }))
  card('item-1')
  expect(await seen('tabs')).toEqual({ shown: [], more: 'Mais 2 avisos.' })

  act(() => useShellPlace.setState({ chatting: true }))
  expect((await seen('chat')).shown[0]).toMatch(/Doom Loop/)
  act(() => useShellPlace.setState({ chatting: false }))
  expect(await seen('tabs')).toEqual({ shown: ['forget'], more: 'Mais 1 aviso.' })
})

it('does not take the second click of a double click as the answer to the next notice', async () => {
  openWindow()
  act(() => saying.setState({ forget: true, campaign: true }))
  await seen('chat')
  await readIt()
  const press = (): void =>
    void fireEvent.click(document.querySelector('#chat .app-notices > :not([hidden]) button')!)
  press()
  expect((await seen('chat')).shown).toEqual(['campaign'])
  press()
  expect((await seen('chat')).shown).toEqual(['campaign'])

  await readIt()
  press()
  expect((await seen('chat')).shown).toEqual([])
})

const goOn = (side: 'chat' | 'tabs'): void =>
  void fireEvent.click(document.querySelector(`#${side} .more-notices`)!)
const spoken = (side: 'chat' | 'tabs'): string | null =>
  document.querySelector(`#${side} [role="status"].notice-spoken`)!.textContent

it('goes on to the next one without closing the one in front, and round to it again', async () => {
  openWindow()
  card('item-1')
  act(() => saying.setState({ forget: true, campaign: true }))
  const both = 'Mais 2 avisos.'
  expect((await seen('chat')).more).toBe(both)
  for (const words of [/^forget$/, /^campaign$/, /Doom Loop/]) {
    goOn('chat')
    const now = await seen('chat')
    expect(now.shown[0]).toMatch(words)
    expect(now.more).toBe(both)
  }
  // Another item copied is seen at once, whatever was open.
  goOn('chat')
  card('item-2')
  expect((await seen('chat')).shown[0]).toMatch(/Doom Loop/)
  // Answered, the one the person went on to gives its place to the first.
  goOn('chat')
  await readIt()
  fireEvent.click(document.querySelector('#chat .app-notices > :not([hidden]) button')!)
  expect((await seen('chat')).shown[0]).toMatch(/Doom Loop/)
})

it('goes on over the tabs too, while the button tells of an item not seen yet', async () => {
  openWindow(true)
  card('item-1')
  act(() => saying.setState({ forget: true, campaign: true }))
  expect(await seen('tabs')).toEqual({ shown: [], more: 'Mais 2 avisos.' })
  goOn('tabs')
  expect(await seen('tabs')).toEqual({ shown: ['forget'], more: 'Mais 1 aviso.' })
  goOn('tabs')
  expect((await seen('tabs')).shown).toEqual(['campaign'])
})

it('puts no internet last, and first where the internet is needed', async () => {
  openWindow()
  network(false)
  act(() => saying.setState({ campaign: true }))
  expect((await seen('chat')).shown).toEqual(['campaign'])
  act(() => useShellPlace.setState({ tab: 'web' }))
  expect((await seen('chat')).shown[0]).toMatch(/internet/i)
  act(() => useShellPlace.setState({ tab: 'tree' }))
  expect((await seen('chat')).shown).toEqual(['campaign'])
  // Also when the person had gone round to the first again.
  goOn('chat')
  goOn('chat')
  expect((await seen('chat')).shown).toEqual(['campaign'])
  act(() => useShellPlace.setState({ tab: 'web' }))
  expect((await seen('chat')).shown[0]).toMatch(/internet/i)
})

it('says aloud each notice that comes to the front, once', async () => {
  openWindow()
  act(() => saying.setState({ forget: true, campaign: true }))
  await seen('chat')
  expect(spoken('chat')).toBe('forget')
  goOn('chat')
  expect(spoken('chat')).toBe('campaign')
  // The item has its own words for this.
  card('item-1')
  await seen('chat')
  expect(spoken('chat')).toBe('')
})

it('keeps the keyboard in the notices when the one it was on goes away', async () => {
  openWindow()
  act(() => saying.setState({ forget: true, campaign: true }))
  await seen('chat')
  const button = (): HTMLElement =>
    document.querySelector('#chat .app-notices > :not([hidden]) button')!
  const front = (): Element => document.querySelector('#chat .app-notices > :not([hidden])')!
  act(() => button().focus())
  card('item-1')
  await seen('chat')
  expect(document.activeElement).toBe(front())
  expect(front().textContent).toMatch(/Doom Loop/)

  // Who is writing elsewhere keeps their place.
  const field = document.body.appendChild(document.createElement('textarea'))
  act(() => field.focus())
  card(null)
  await seen('chat')
  expect(document.activeElement).toBe(field)
  field.remove()
})

it('does not take a press on a button that has just come under the mouse', async () => {
  openWindow()
  const dismiss = vi.fn(() => Promise.resolve())
  Object.assign(window.api.poe2CopiedItem, { dismiss })
  const looking = { ...copiedCard({ answer: 'better' }), id: 'item-1' }
  act(() =>
    useCopiedItem.setState({
      state: { on: true, broken: false, card: { ...looking, result: null } }
    })
  )
  await seen('chat')
  await readIt()
  card('item-1')
  await seen('chat')
  const close = (): void => void fireEvent.click(document.querySelector('#chat .copied-close')!)
  close()
  expect(dismiss).not.toHaveBeenCalled()
  await readIt()
  close()
  expect(dismiss).toHaveBeenCalledWith('item-1')
})

it('takes the next step of a press soon, and never the second click of a double click', async () => {
  openWindow()
  const wear = vi.fn(() => Promise.resolve())
  Object.assign(window.api, { poe2Live: { wear } })
  card('item-1')
  await seen('chat')
  await readIt()
  const step = (): HTMLElement => document.querySelector('#chat .copied-wear button')!
  const pause = (ms: number): Promise<void> =>
    act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const wearing = [...document.querySelectorAll<HTMLElement>('#chat button')].find((button) =>
    /wearing|usando/.test(button.textContent ?? '')
  )!
  fireEvent.click(wearing, { detail: 1 })
  await seen('chat')
  expect(step()).not.toBeNull()
  // Of a double click: the quick one, and the slow one that Windows still counts as the second.
  fireEvent.click(step(), { detail: 1 })
  await pause(350)
  fireEvent.click(step(), { detail: 2 })
  expect(wear).not.toHaveBeenCalled()
  fireEvent.click(step(), { detail: 1 })
  await seen('chat')
  expect(wear).toHaveBeenCalledWith([expect.objectContaining({ slot: 'Ring 1' })], null)
})
