// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Account, Poe2AccountsState } from '../../../../../shared/poe2/accounts'
import { forgetAccounts, useAccountsState } from '../../accounts/accounts-store'
import { aiById } from '../../ai/ai-registry'
import { updatePreferences } from '../../preferences/preferences-store'
import { AccountPicker } from './AccountPicker'

const connectTo = vi.hoisted(() => vi.fn())
vi.mock('../use-account', () => ({ useAccount: () => ({ connectTo }) }))

const account = (id: string, change: Partial<Poe2Account> = {}): Poe2Account => ({
  id,
  person: 'someone',
  ai: 'chatgpt',
  name: `${id}@example.com`,
  email: `${id}@example.com`,
  plan: 'plus',
  active: false,
  needsSignIn: false,
  old: false,
  limits: { fiveHours: null, week: null, readAt: null, state: 'unknown' },
  ...change
})
const know = (...accounts: Poe2Account[]): void =>
  useAccountsState.setState({ state: { accounts, withoutAccount: [] } satisfies Poe2AccountsState })
const select = vi.fn(async () => {})
const refreshLimits = vi.fn(async () => {})

const picker = (answering = false): React.JSX.Element => (
  <AccountPicker ai={aiById('chatgpt')} talking answering={answering} />
)
const open = (): void => {
  render(picker())
  fireEvent.click(screen.getByRole('button', { name: /^ChatGPT/ }))
}

beforeEach(() => {
  updatePreferences({ language: 'pt' })
  vi.stubGlobal('api', { ...window.api, poe2Accounts: { select, refreshLimits } })
})
afterEach(() => {
  cleanup()
  act(forgetAccounts)
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('offers no choice for an only account, and never makes a number up', () => {
  know(account('um', { active: true }))
  open()
  expect(screen.getByText('limite de uso não informado')).toBeTruthy()
  expect(screen.getAllByText('não informado')).toHaveLength(2)
  expect(document.querySelector('[aria-pressed]')).toBeNull()
  expect(screen.queryByText(/nunca troca/)).toBeNull()
})

it('changes only on the click, and says what happens to the open conversation', async () => {
  know(account('um', { active: true }), account('dois'))
  open()
  expect(select).not.toHaveBeenCalled()
  select.mockImplementationOnce(async () => know(account('um'), account('dois', { active: true })))
  await act(async () => fireEvent.click(screen.getByRole('button', { name: /dois@example/ })))
  expect(select).toHaveBeenCalledExactlyOnceWith('dois')
  expect(screen.getByRole('status').textContent).toContain('gasta um pouco do limite')
  expect(screen.getByRole('status').textContent).toContain('dois@example.com')
})

it('asks for the sign-in of the very account the person clicked', () => {
  know(account('um', { active: true }), account('dois', { needsSignIn: true }))
  open()
  fireEvent.click(screen.getByRole('button', { name: 'Entrar de novo' }))
  expect(connectTo).toHaveBeenCalledExactlyOnceWith('dois')
  expect(refreshLimits).toHaveBeenCalledExactlyOnceWith('um')
})

it('says on the button that the account in use needs its sign-in', () => {
  know(account('um', { active: true, needsSignIn: true }))
  open()
  expect(
    screen.getByRole('button', { name: 'ChatGPT. um@example.com \u00b7 Precisa entrar de novo' })
  )
  expect(screen.queryByText('limite de uso não informado')).toBeNull()
})

it('offers the account that is left when none is in use, by click', () => {
  know(account('dois'))
  render(picker())
  expect(screen.getByText('Escolher conta')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^ChatGPT/ }))
  expect(select).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /dois@example/ }))
  expect(select).toHaveBeenCalledExactlyOnceWith('dois')
})

it('says the same number on the button and in the list, and when it was read', () => {
  const readAt = new Date(2026, 11, 23, 9, 5).getTime()
  const limits = { usedPercent: 99.6, resetsAt: null }
  know(
    account('um', { active: true, limits: { fiveHours: limits, week: null, readAt, state: 'ok' } })
  )
  open()
  expect(screen.getByText('99%')).toBeTruthy()
  expect(screen.getByText('99% usado')).toBeTruthy()
  expect(screen.getByText(/^Lido: .*09:05/)).toBeTruthy()
})

it('tells a failed reading from an AI that did not say', () => {
  know(
    account('um', {
      active: true,
      limits: { fiveHours: null, week: null, readAt: null, state: 'failed' }
    })
  )
  open()
  expect(screen.getByText('limite não lido')).toBeTruthy()
  expect(screen.getAllByText('não consegui ler')).toHaveLength(2)
})

const NOW = new Date(2026, 11, 23, 12, 0).getTime()
const read = (readAt: number, resetsAt: number | null = null): void =>
  know(
    account('um', {
      active: true,
      limits: { fiveHours: { usedPercent: 40, resetsAt }, week: null, readAt, state: 'ok' }
    })
  )

it('reads the limits again after each answer, once a minute at most', () => {
  vi.useFakeTimers({ now: NOW })
  read(NOW - 600_000)
  const { rerender } = render(picker(true))
  expect(refreshLimits).not.toHaveBeenCalled()
  rerender(picker(false))
  act(() => void vi.advanceTimersByTime(0))
  expect(refreshLimits).toHaveBeenCalledExactlyOnceWith('um')
  act(() => read(Date.now()))
  for (let answer = 0; answer < 3; answer += 1) {
    act(() => void vi.advanceTimersByTime(5_000))
    rerender(picker(true))
    rerender(picker(false))
  }
  expect(refreshLimits).toHaveBeenCalledOnce()
  act(() => void vi.advanceTimersByTime(60_000))
  expect(refreshLimits).toHaveBeenCalledTimes(2)
  act(() => read(Date.now()))
  act(() => void vi.advanceTimersByTime(3_600_000))
  expect(refreshLimits).toHaveBeenCalledTimes(2)
})

it('reads the limits again once the hour of the return has passed, and only once', () => {
  vi.useFakeTimers({ now: NOW })
  read(NOW, NOW + 3_600_000)
  render(picker())
  act(() => void vi.advanceTimersByTime(3_500_000))
  expect(refreshLimits).not.toHaveBeenCalled()
  act(() => void vi.advanceTimersByTime(120_000))
  expect(refreshLimits).toHaveBeenCalledExactlyOnceWith('um')
  act(() => read(Date.now(), NOW + 9 * 3_600_000))
  act(() => void vi.advanceTimersByTime(3_600_000))
  expect(refreshLimits).toHaveBeenCalledOnce()
})

it('tries again when the reading at the return fails, each time later', () => {
  vi.useFakeTimers({ now: NOW })
  read(NOW, NOW + 60_000)
  render(picker())
  const askedAfter = (ms: number): number => {
    act(() => void vi.advanceTimersByTime(ms))
    return refreshLimits.mock.calls.length
  }
  expect(askedAfter(65_000)).toBe(1)
  expect(askedAfter(60_000)).toBe(2)
  expect(askedAfter(60_000)).toBe(2)
  expect(askedAfter(60_000)).toBe(3)
  act(() => read(Date.now(), NOW + 9 * 3_600_000))
  expect(askedAfter(3_600_000)).toBe(3)
})

it('reads the limits with the clock set back, by the button and after an answer', () => {
  vi.useFakeTimers({ now: NOW })
  read(NOW + 3_600_000, NOW + 9 * 3_600_000)
  const { rerender } = render(picker(true))
  rerender(picker())
  act(() => void vi.advanceTimersByTime(60_000))
  expect(refreshLimits).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: /^ChatGPT/ }))
  refreshLimits.mockClear()
  fireEvent.click(screen.getByRole('button', { name: 'Ler os limites de novo' }))
  expect(refreshLimits).toHaveBeenCalledExactlyOnceWith('um')
})
