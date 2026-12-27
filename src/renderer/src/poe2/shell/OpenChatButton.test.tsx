// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedResult } from '../../../../shared/poe2/copied-item'
import { copiedCard } from '../copied-item/copied-item.fixture'
import { CopiedItemPanel } from '../copied-item/CopiedItemPanel'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useWindows } from '../windows/windows-store'
import { OpenChatButton } from './OpenChatButton'
import { useShellPlace } from './shell-place'

const copy = (result: Partial<CopiedResult> | null, id = 'item-1'): void =>
  act(() =>
    useCopiedItem.setState({
      state: { on: true, broken: false, card: { ...copiedCard(result), id } }
    })
  )
const words = (): string | null => screen.getByRole('button').textContent

beforeEach(() => {
  useCopiedItem.setState({ state: null, seen: null })
  useWindows.setState({ state: null })
  useShellPlace.setState({ tab: 'tree', chatting: false })
})
afterEach(cleanup)

it('says at once what became of an item copied in another tab, and leaves the tab open', () => {
  render(<OpenChatButton />)
  const before = words()
  copy(null)
  expect(words()).toMatch(/Doom Loop$/)
  expect(words()).not.toBe(before)
  copy({ answer: 'trade-off' })
  expect(words()).toMatch(/^(Você decide|Your call) Doom Loop$/)
  expect(useShellPlace.getState()).toMatchObject({ tab: 'tree', chatting: false })
  fireEvent.click(screen.getByRole('button'))
  expect(useShellPlace.getState()).toMatchObject({ tab: 'tree', chatting: true })
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card: null } }))
  expect(words()).toBe(before)
})

it('leaves it to the small window while that one shows it', () => {
  useWindows.setState({ state: { miniShown: true } as never })
  render(<OpenChatButton />)
  const before = words()
  copy({ answer: 'better' })
  expect(words()).toBe(before)
})

/** Both sides, as in the window; the styles hide one of them when it is narrow. */
function openWindow(narrow: boolean): { button: () => HTMLElement; before: string | null } {
  vi.stubGlobal('matchMedia', () => ({
    matches: narrow,
    addEventListener: () => {},
    removeEventListener: () => {}
  }))
  const never = () => () => {}
  Object.assign(window, {
    api: { poe2CopiedItem: { onChanged: never, onWanted: never, get: () => new Promise(() => {}) } }
  })
  const { container } = render(
    <>
      <CopiedItemPanel />
      <OpenChatButton />
    </>
  )
  const button = (): HTMLElement => container.querySelector<HTMLElement>('.open-chat')!
  return { button, before: button().textContent }
}
const goBack = (): void => act(() => useShellPlace.setState({ chatting: false }))

it('is as before once the card was seen in the conversation, and a new item is told again', () => {
  const { button, before } = openWindow(true)
  copy({ answer: 'better' })
  expect(button().textContent).toContain('Doom Loop')
  fireEvent.click(button())
  goBack()
  expect(button().textContent).toBe(before)
  expect(button().dataset.item).toBeUndefined()
  // Measured again for another stage, it is still the item the person saw.
  copy(null)
  copy({ answer: 'trade-off' })
  expect(button().textContent).toBe(before)
  copy({ answer: 'trade-off' }, 'item-2')
  expect(button().textContent).toContain('Doom Loop')
  expect(button().dataset.item).toBe('')
})

it('still tells the answer when the person left the conversation before it came', () => {
  const { button } = openWindow(true)
  copy(null)
  fireEvent.click(button())
  goBack()
  expect(button().dataset.item).toBe('')
  copy({ answer: 'better' })
  expect(button().textContent).toContain('Doom Loop')
})

it('takes a card as seen with the conversation open, in a wide window or in the small one', () => {
  const wide = openWindow(false)
  copy({ answer: 'better' })
  expect(wide.button().textContent).toBe(wide.before)
  cleanup()

  const narrow = openWindow(true)
  act(() => useWindows.setState({ state: { miniShown: true } as never }))
  copy({ answer: 'better' }, 'item-2')
  act(() => useWindows.setState({ state: { miniShown: false } as never }))
  expect(narrow.button().textContent).toBe(narrow.before)

  act(() => useShellPlace.setState({ chatting: true }))
  copy({ answer: 'better' }, 'item-3')
  goBack()
  expect(narrow.button().textContent).toBe(narrow.before)
})
