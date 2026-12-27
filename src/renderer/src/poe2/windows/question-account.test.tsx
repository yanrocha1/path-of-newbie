// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Poe2Account } from '../../../../shared/poe2/accounts'
import { elsewhere, type QuestionPlace } from '../../../../shared/poe2/windows/question'
import {
  changeAccount,
  forgetAccounts,
  noteSignIn,
  stillAnswersTo,
  useAccountsState
} from '../accounts/accounts-store'
import { aiById } from '../ai/ai-registry'
import { updatePreferences } from '../preferences/preferences-store'

vi.mock('@/store', () => ({ useAppStore: () => null }))
vi.mock('../chat/chat-selection', () => ({ openPastChat: () => {} }))
vi.mock('../chat/kept-chats', () => ({ useKeptChats: () => [] }))
const { useQuestionPlace } = await import('./question-place')

const account = (id: string, person: string, active = true): Poe2Account => ({
  id,
  person,
  ai: 'claude',
  name: `${person}@example.com`,
  email: `${person}@example.com`,
  plan: null,
  active,
  needsSignIn: false,
  old: false,
  limits: { fiveHours: null, week: null, readAt: null, state: 'unknown' }
})
const know = (...accounts: Poe2Account[]): void =>
  act(() =>
    useAccountsState.setState({
      state: { accounts, withoutAccount: accounts.some(({ active }) => active) ? [] : ['claude'] }
    })
  )

/** The conversation on the screen, with whoever is signed in. */
const open = (ai: 'claude' | 'opencode' = 'claude') => {
  vi.stubGlobal('api', { poe2Windows: { onOpenChat: () => () => {} } })
  updatePreferences({ ai })
  const { result } = renderHook(() => useQuestionPlace('chat-one'))
  signIns = () => result.current.signIns
  return () => result.current.place
}
let signIns: () => number | null
const said = (from: QuestionPlace | null, shown: QuestionPlace | null) =>
  elsewhere({ id: 'question-1', text: 'E agora?', state: null, from }, shown, null)?.is ?? null

afterEach(() => {
  cleanup()
  act(() => forgetAccounts())
})

it('notices at once that the person changed account, and that they came back', () => {
  know(account('1', 'um'), account('2', 'dois', false))
  const place = open()
  const written = place()
  know(account('1', 'um', false), account('2', 'dois'))
  expect(said(written, place())).toBe('account')
  know(account('1', 'um'), account('2', 'dois', false))
  expect(said(written, place())).toBeNull()
})

it('takes the same person signing in again for the same', () => {
  know(account('1', 'um'))
  const place = open()
  const written = place()
  know(account('3', 'um'))
  expect(said(written, place())).toBeNull()
})

it('notices that the only account was taken out', () => {
  know(account('1', 'um'))
  const place = open()
  const written = place()
  know()
  expect(said(written, place())).toBe('account')
})

it('tells each time somebody signs in, also the same person over a login that ended', () => {
  know()
  open()
  expect(signIns()).toBeNull()
  know(account('1', 'um'))
  const first = signIns()
  expect(first).not.toBeNull()
  know({ ...account('1', 'um'), needsSignIn: true })
  expect(signIns()).toBeNull()
  know(account('1', 'um'))
  act(() => noteSignIn('chatgpt'))
  expect(signIns()).toBe(first)
  act(() => noteSignIn('claude'))
  expect(signIns()).toBe(first! + 1)
})

it('never says whose account it is', () => {
  know(account('1', 'um'))
  expect(JSON.stringify(open()())).not.toContain('@')
})

it('asks no account of the free AI, known or not', () => {
  const place = open('opencode')
  const written = place()
  know(account('1', 'um'))
  expect(said(written, place())).toBeNull()
  expect(written?.account).toBe('free')
})

it('holds what is meant for an account while the person changes it, told here or not', async () => {
  const claude = aiById('claude')
  const state = (...accounts: Poe2Account[]) => ({ accounts, withoutAccount: [] })
  const get = vi.fn(async () => state(account('1', 'um')))
  let changed = (): void => {}
  const select = vi.fn(() => new Promise<void>((resolve) => void (changed = resolve)))
  vi.stubGlobal('api', { poe2Accounts: { get, select, onChanged: () => () => {} } })
  know(account('1', 'um'))
  expect(await stillAnswersTo(claude, 'um')).toBe(true)

  const change = changeAccount('2')
  expect(await stillAnswersTo(claude, 'um')).toBe(false)
  changed()
  await change
  // This page still shows the first one.
  get.mockResolvedValue(state(account('2', 'dois')))
  expect(await stillAnswersTo(claude, 'um')).toBe(false)
  expect(await stillAnswersTo(claude, 'dois')).toBe(true)
  expect(await stillAnswersTo(aiById('opencode'), 'free')).toBe(true)
})
