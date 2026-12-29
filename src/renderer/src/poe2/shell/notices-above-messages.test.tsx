// @vitest-environment happy-dom
// The heights themselves are measured in a real window: tests/poe2-room/room-to-read.spec.ts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NOTICE_WAITS_MS } from '../browser/PageNotices'
import { copiedCard, copiedWorth } from '../copied-item/copied-item.fixture'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useWindows } from '../windows/windows-store'
import { AppNotices } from './AppNotices'
import { useShellPlace } from './shell-place'

const TOP = 48
const FIELD = 150
/** How tall the page says that each thing is: this DOM lays nothing out. */
let tall: { column: number; notice: number }
const dismiss = vi.fn(async () => undefined)

beforeEach(() => {
  tall = { column: 768, notice: 190 }
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.matches('.chat-top') ? TOP : this.matches('.poe2-compose') ? FIELD : 0
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => tall.column)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => tall.notice)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {}
  }))
  const never = () => () => {}
  Object.assign(window, {
    api: {
      poe2CopiedItem: {
        onChanged: never,
        onWanted: never,
        get: () => new Promise(() => {}),
        dismiss
      }
    }
  })
  usePoe2Preferences.setState({ language: 'en', panelHidden: false, chatOpen: true })
  useCopiedItem.setState({ state: null, seen: null })
  useWindows.setState({ state: null })
  useShellPlace.setState({ tab: 'build', chatting: false })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const column = (isTalking: boolean): React.JSX.Element => (
  <div className="chat-column">
    <div className="chat-top" />
    <AppNotices side="chat" isTalking={isTalking} />
    <form className="poe2-compose">
      <textarea aria-label="question" />
    </form>
  </div>
)
const settle = (ms = 0): Promise<void> =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
const copy = (): void =>
  act(() =>
    useCopiedItem.setState({
      state: {
        on: true,
        broken: false,
        card: { ...copiedCard({ answer: 'better' }), worth: copiedWorth, asksWorth: true }
      }
    })
  )
const offline = (): void =>
  act(() => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    window.dispatchEvent(new Event('offline'))
  })
const fold = (): string | undefined =>
  document.querySelector<HTMLElement>('.app-notices')!.dataset.fold
const line = (): HTMLElement | null => document.querySelector('.folded')

it('keeps the name, the answer and the value of an item, and one line once there are messages', async () => {
  const { rerender } = render(column(false))
  copy()
  await settle()
  expect(fold()).toBe('closed')
  expect(line()!.dataset.line).toBe('false')
  rerender(column(true))
  await settle()
  expect(line()!.dataset.line).toBe('true')
  for (const words of ['Doom Loop', 'Worth using', '0.7 to 1.1 Exalted']) {
    expect(line()!.textContent).toContain(words)
  }
  expect(line()!.querySelector('.copied-image')).not.toBeNull()
})

it('has a single line for the item in a low window, even before any message', async () => {
  tall.column = 434
  render(column(false))
  copy()
  await settle()
  expect(line()!.dataset.line).toBe('true')
})

it('opens the rest with a press, and gives the messages back with Esc or on the way to the field', async () => {
  render(column(true))
  copy()
  await settle()
  await settle(NOTICE_WAITS_MS)
  const open = (): void => void fireEvent.click(line()!.querySelector('.copied-row')!)
  open()
  expect(fold()).toBe('open')
  // Up to the field, and no further.
  expect(document.querySelector<HTMLElement>('.app-notices')!.style.maxHeight).toBe(
    `${768 - TOP - FIELD}px`
  )
  fireEvent.keyDown(document.querySelector('.app-notices .copied-item')!, { key: 'Escape' })
  expect(fold()).toBe('closed')
  // A press right after another may be the end of a double click.
  await settle(350)
  open()
  expect(fold()).toBe('open')
  fireEvent.focusIn(screen.getByLabelText('question'))
  expect(fold()).toBe('closed')
  expect(dismiss).not.toHaveBeenCalled()
})

it('folds any other notice only when it takes more than its share', async () => {
  tall.notice = 180
  render(column(false))
  offline()
  await settle()
  // A third of 768 - 48 - 150.
  expect(fold()).toBeUndefined()
  cleanup()
  tall.notice = 200
  render(column(false))
  await settle()
  expect(fold()).toBe('closed')
  expect(line()!.textContent).toContain('No internet')
  cleanup()
  // With messages, only what already is a line stays as it is.
  tall.notice = 100
  render(column(true))
  await settle()
  expect(fold()).toBe('closed')
  cleanup()
  tall.notice = 50
  render(column(true))
  await settle()
  expect(fold()).toBeUndefined()
})
