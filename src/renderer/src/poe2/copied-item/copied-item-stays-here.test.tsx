// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CopiedItemCard, CopiedItemState } from '../../../../shared/poe2/copied-item'
import { useKeptBuilds } from '../build/kept-builds'
import { newQuestion, writeNewQuestion } from '../chat/new-question'
import { textsIn } from '../i18n/texts'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useWindows } from '../windows/windows-store'
import { copiedCard } from './copied-item.fixture'
import { askAboutCopied } from './copied-question'
import { CopiedItemPanel } from './CopiedItemPanel'
import { useCopiedItem } from './copied-item-store'
import { HiddenByGame } from './HiddenByGame'

/** Everything this window asked of the app, by name. */
let calls: string[]
let copy: (state: CopiedItemState) => void

beforeEach(() => {
  calls = []
  const answers: Record<string, unknown> = {
    'poe2CopiedItem.get': Promise.resolve({ on: true, broken: false, card: null }),
    'poe2CopiedItem.dismiss': Promise.resolve()
  }
  const api = new Proxy(
    {},
    {
      get: (_api, area: string) =>
        new Proxy(
          {},
          {
            get: (_area, name: string) => (given: unknown) => {
              calls.push(`${area}.${name}`)
              if (name === 'onChanged') {
                copy = given as typeof copy
              }
              return answers[`${area}.${name}`] ?? (() => {})
            }
          }
        )
    }
  )
  Object.assign(window, { api })
  usePoe2Preferences.setState({ language: 'en' })
  writeNewQuestion('')
  useCopiedItem.setState({ state: null, seen: null })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('a copied item goes to no AI: only the Ask button writes, and only in the question box', async () => {
  const fetched = vi.spyOn(globalThis, 'fetch')
  render(<CopiedItemPanel />)
  await act(async () => {})
  calls = []

  const card = copiedCard({ answer: 'better' })
  await act(async () => copy({ on: true, broken: false, card: { ...card, result: null } }))
  await act(async () => copy({ on: true, broken: false, card }))
  expect(screen.getByText('Worth using')).toBeTruthy()
  expect(calls).toEqual([])
  expect(fetched).not.toHaveBeenCalled()
  expect(newQuestion()).toBe('')

  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  expect(newQuestion()).toBe(askAboutCopied(card, textsIn('en')))
  expect(newQuestion()).toContain('Doom Loop')
  expect(calls.filter((name) => name !== 'poe2CopiedItem.dismiss')).toEqual([])
  expect(fetched).not.toHaveBeenCalled()
})

it('with the answer, says that the game hides it, until the person closes that', async () => {
  const says = /does not show over the game/
  render(
    <>
      <CopiedItemPanel />
      <HiddenByGame />
    </>
  )
  const change = vi.fn(async () => ({ overHidden: false }))
  Object.assign(window, { api: { ...window.api, poe2Windows: { change } } })
  await act(async () => useWindows.setState({ state: { overHidden: true } as never }))
  // Nothing was copied, so there is no answer to speak of.
  expect(screen.queryByText(says)).toBeNull()
  await act(async () => copy({ on: true, broken: false, card: copiedCard({ answer: 'better' }) }))
  expect(screen.getByText('Worth using')).toBeTruthy()
  expect(screen.getByText(says).textContent).toContain('“Windowed Fullscreen”')

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Got it' })))
  expect(change).toHaveBeenCalledExactlyOnceWith({ name: 'overHidden', value: false })
  expect(screen.queryByText(says)).toBeNull()
  expect(screen.getByText('Worth using')).toBeTruthy()
  useWindows.setState({ state: null })
})

it('with the value off, the button to turn it on comes whenever the site would be asked', async () => {
  const button = (): HTMLElement | null => screen.queryByRole('button', { name: /^Turn on: / })
  const shown = async (card: CopiedItemCard, asksSite = false): Promise<boolean> => {
    await act(async () => copy({ on: true, broken: false, asksSite, card }))
    return button() !== null
  }
  render(<CopiedItemPanel />)
  await act(async () => {})
  const measured = copiedCard({ answer: 'better', search: { query: {} } as never })
  // The app does not know what the person wears yet: the value never depended on it.
  const alone = copiedCard({ answer: 'alone', sale: null, search: null })
  const unknown = copiedCard({ answer: 'not-measured', why: 'which-character', search: null })
  expect(await shown(measured)).toBe(true)
  expect(await shown(alone)).toBe(true)
  expect(await shown(unknown)).toBe(true)

  expect(await shown(alone, true)).toBe(false)
  expect(await shown({ ...alone, result: null })).toBe(false)
  expect(await shown({ ...alone, text: `${alone.text}\nUnidentified` })).toBe(false)
  expect(await shown(copiedCard({ sale: { answer: 'vendor', why: null } as never }))).toBe(false)
})

it('never asks which build is played without a way to answer', async () => {
  // The item asks for more than the character in play has: only the judge of the item doubts it.
  const monk = { id: 'monk', className: 'monk', level: 2, points: 1, at: '' }
  const owner = { exact: [], wide: [] }
  const kept = (id: string): object => ({
    id,
    name: id,
    className: 'Monk',
    characters: id === 'Palm' ? ['monk'] : [],
    refused: [],
    owner
  })
  useLive.setState({ state: { on: true, character: monk, characters: [monk] } as never })
  useKeptBuilds.setState({ kept: [kept('Palm'), kept('Bell')] as never })
  const played: unknown[] = []
  const poe2Live = { playing: async (build: string) => void played.push(build) }
  render(<CopiedItemPanel />)
  await act(async () => {})
  Object.assign(window, { api: { ...window.api, poe2Live } })
  const card = copiedCard({ answer: 'not-measured', why: 'which-character', search: null })
  await act(async () => copy({ on: true, broken: false, card }))
  expect(screen.getByText(/Which build are you playing/)).toBeTruthy()
  await act(async () => fireEvent.click(screen.getByRole('button', { name: /Bell/ })))
  expect(played).toEqual(['Bell'])

  await act(async () => useKeptBuilds.setState({ kept: [] }))
  expect(screen.getByRole('button', { name: textsIn('en').t('playedBring') })).toBeTruthy()
  useLive.setState({ state: null })
})
