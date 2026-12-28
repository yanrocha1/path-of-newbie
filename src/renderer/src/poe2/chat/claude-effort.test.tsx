// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { forgetAccounts } from '../accounts/accounts-store'
import { aiById } from '../ai/ai-registry'
import { rememberAiOption, updatePreferences } from '../preferences/preferences-store'
import { GIVE_UP_MS, useModelLists } from './model-lists'
import { useLaunchOptions } from './use-launch-options'

vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: vi.fn(async () => ({ origin: 'unknown' }))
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
})
afterEach(async () => {
  cleanup()
  act(forgetAccounts)
  await vi.advanceTimersByTimeAsync(GIVE_UP_MS * 2)
  vi.useRealTimers()
})

async function withoutList(model: string, effort: string) {
  rememberAiOption('claude', 'model', model)
  rememberAiOption('claude', 'effort', effort)
  const hook = renderHook(() =>
    useLaunchOptions(aiById('claude'), { installed: true, signedIn: true })
  )
  await act(async () => void (await vi.advanceTimersByTimeAsync(GIVE_UP_MS)))
  const option = (id: string) => {
    const found = hook.result.current.snapshot.find((entry) => entry.id === id)
    return found?.kind.type === 'select' ? { ...found, kind: found.kind } : undefined
  }
  return { hook, option }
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
