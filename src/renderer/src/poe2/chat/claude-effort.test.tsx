// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Account } from '../../../../shared/poe2/accounts'
import { forgetAccounts, useAccountsState } from '../accounts/accounts-store'
import { aiById } from '../ai/ai-registry'
import { rememberAiOption, updatePreferences } from '../preferences/preferences-store'
import { GIVE_UP_MS, useModelLists } from './model-lists'
import { useLaunchOptions } from './use-launch-options'

const ask = vi.hoisted(() => vi.fn())
vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: ask
}))
vi.mock('./use-account', () => ({
  useOnline: () => true,
  useAccount: () => ({ installed: true, signedIn: true, notice: 'none' })
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('api', { app: {} })
  updatePreferences({ language: 'pt', ai: 'claude', aiOptions: {} })
  useModelLists.setState({}, true)
  ask.mockReset().mockResolvedValue({ origin: 'unknown' })
  const account = { id: 'a', person: 'someone', ai: 'claude', active: true } as Poe2Account
  useAccountsState.setState({ state: { accounts: [account], withoutAccount: [] } })
})
afterEach(async () => {
  cleanup()
  act(forgetAccounts)
  await vi.advanceTimersByTimeAsync(GIVE_UP_MS * 2)
  vi.useRealTimers()
})

function menu(picks: Record<string, string>, id: 'claude' | 'chatgpt' = 'claude') {
  for (const [option, value] of Object.entries(picks)) {
    rememberAiOption(id, option, value)
  }
  const hook = renderHook(() => useLaunchOptions(aiById(id), { installed: true, signedIn: true }))
  const option = (id: string) => {
    const found = hook.result.current.snapshot.find((entry) => entry.id === id)
    return found?.kind.type === 'select' ? { ...found, kind: found.kind } : undefined
  }
  const pick = (id: string, value: string) =>
    act(async () => void (await hook.result.current.surface.setOption(id, value)))
  const open = () => act(async () => hook.result.current.surface.demandModelCatalog?.())
  return { hook, option, pick, open }
}
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

async function withoutList(model: string, effort: string) {
  const shown = menu({ model, effort })
  await pass(GIVE_UP_MS)
  return shown
}

it('changes the effort of a saved full model name when Claude lists nothing', async () => {
  const { hook, option } = await withoutList('claude-opus-5-6', 'medium')
  expect(option('model')?.kind.currentValue).toBe('claude-opus-5-6')
  expect(option('model')?.kind.choices.map((choice) => choice.label)).toEqual([
    'Fable',
    'Opus 5.6',
    'Sonnet',
    'Haiku'
  ])
  expect(option('effort')?.settable).toBe(true)
  await act(async () => void (await hook.result.current.surface.setOption('effort', 'xhigh')))
  expect(option('effort')?.kind.currentValue).toBe('xhigh')
  expect(hook.result.current.launchOptions).toEqual({ model: 'claude-opus-5-6', effort: 'xhigh' })
})

it('invents no levels for a family it does not know', async () => {
  const { option } = await withoutList('claude-saga-7', 'medium')
  expect(option('model')?.kind.choices).toHaveLength(5)
  expect(option('effort')?.settable).toBe(false)
  expect(option('effort')?.kind.choices).toHaveLength(1)
})

it.each(['never answers', 'answers nothing'])(
  'leaves the effort free at every opening while the list %s',
  async (how) => {
    ask.mockImplementation(() =>
      how === 'never answers' ? new Promise(() => {}) : Promise.resolve({ origin: 'unknown' })
    )
    const { hook, option, pick, open } = menu({ model: 'claude-opus-5-6', effort: 'medium' })
    // The very first drawing, with no time gone by.
    expect(option('effort')).toMatchObject({ settable: true, kind: { currentValue: 'medium' } })
    await pass(GIVE_UP_MS)
    for (const level of ['max', 'low']) {
      const asked = ask.mock.calls.length
      await open()
      expect(ask.mock.calls.length).toBeGreaterThan(asked)
      expect(hook.result.current.models?.isLooking).toBe(true)
      expect(option('model')?.kind.choices).toHaveLength(4)
      expect(option('effort')?.kind.choices).toHaveLength(5)
      await pick('effort', level)
      expect(option('effort')?.kind.currentValue).toBe(level)
      expect(hook.result.current.launchOptions).toEqual({ model: 'claude-opus-5-6', effort: level })
      await pass(GIVE_UP_MS)
    }
  }
)

it('keeps what was picked from the reserve when the account list comes', async () => {
  let answer!: (list: unknown) => void
  ask.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  const { hook, option, pick } = menu({ model: 'claude-opus-5-6', effort: 'medium' })
  await pick('effort', 'max')
  const efforts = ['low', 'high', 'max'].map((value) => ({ value, label: value }))
  const row = { label: 'Opus 5.6', resolvedModel: 'claude-opus-5-6', efforts }
  await act(async () =>
    answer({
      origin: 'account',
      models: [
        { ...row, id: 'claude-opus-5-6', isDefault: true },
        { ...row, id: 'opus', isDefault: false }
      ]
    })
  )
  expect(hook.result.current.models?.isLooking).toBe(false)
  expect(option('effort')?.kind.choices.map((choice) => choice.value)).toEqual([
    'low',
    'high',
    'max'
  ])
  expect(hook.result.current.launchOptions).toEqual({ model: 'claude-opus-5-6', effort: 'max' })
})

it('shows and sends the level that runs in place of a saved one the model lacks', async () => {
  const { hook, option } = menu({ model: 'claude-opus-4-6', effort: 'xhigh' })
  expect(option('effort')?.kind.currentValue).toBe('high')
  expect(option('effort')?.kind.choices.map((choice) => choice.value)).toEqual([
    'low',
    'medium',
    'high',
    'max'
  ])
  expect(hook.result.current.launchOptions).toEqual({ model: 'claude-opus-4-6', effort: 'high' })
})

it('offers the effort of the default model without naming a level nobody picked', async () => {
  const { hook, option, pick } = menu({})
  expect(option('effort')).toMatchObject({ settable: true, valueSource: 'unknown' })
  expect(option('effort')?.kind.currentValue).toBeUndefined()
  expect(hook.result.current.launchOptions).toEqual({})
  await pick('effort', 'high')
  expect(option('model')?.kind.currentValue).toBeUndefined()
  expect(option('effort')?.kind.currentValue).toBe('high')
  expect(hook.result.current.launchOptions).toEqual({ effort: 'high' })
})

it('offers no ChatGPT model of the reserve while the account list is looked for', async () => {
  const account = { id: 'b', person: 'someone', ai: 'chatgpt', active: true } as Poe2Account
  useAccountsState.setState({ state: { accounts: [account], withoutAccount: [] } })
  ask.mockReturnValue(new Promise(() => {}))
  const { hook, option, open } = menu({}, 'chatgpt')
  await open()
  expect(hook.result.current.models?.isLooking).toBe(true)
  expect(option('model')?.kind.choices).toEqual([])
})
