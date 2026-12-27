// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { AgentSessionModelCatalogResult } from '../../../../shared/agent-session/agent-session-wire'
import type { Poe2Account } from '../../../../shared/poe2/accounts'
import { forgetAccounts, useAccountsState } from '../accounts/accounts-store'
import { aiById, type AiEntry } from '../ai/ai-registry'
import { updatePreferences } from '../preferences/preferences-store'
import { OptionPickers } from './compose/OptionPickers'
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

const free = aiById('opencode')
const NOTHING = { origin: 'unknown' } as AgentSessionModelCatalogResult
const LISTED = {
  origin: 'account',
  models: [
    { id: 'opencode/big-pickle', label: 'Big Pickle', isDefault: false, efforts: [] },
    {
      id: 'opencode/deepseek-v4.1-flash-free',
      label: 'DeepSeek V4.1 Flash Free',
      isDefault: true,
      efforts: []
    }
  ]
} as unknown as AgentSessionModelCatalogResult
const LOOKING = 'Buscando os modelos…'
const MISSING = /Não consegui buscar os modelos/

function Menu(props: { ai: AiEntry; installed?: boolean; signedIn?: boolean }): React.JSX.Element {
  const { ai, installed = true, signedIn = true } = props
  const { surface, snapshot, models } = useLaunchOptions(ai, { installed, signedIn })
  return (
    <TooltipProvider>
      <OptionPickers
        ai={ai}
        surface={surface}
        snapshot={snapshot}
        search={models}
        isWorking={false}
        focusComposer={() => {}}
      />
    </TooltipProvider>
  )
}
const pass = (ms: number): Promise<void> =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const openMenu = (): Promise<void> =>
  act(async () => void fireEvent.click(screen.getAllByRole('button')[0]!))
const text = (): string => document.body.textContent ?? ''

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('api', { app: {} })
  updatePreferences({ language: 'pt', ai: 'opencode' })
  useModelLists.setState({}, true)
  ask.mockReset()
})
afterEach(async () => {
  cleanup()
  act(forgetAccounts)
  await vi.advanceTimersByTimeAsync(GIVE_UP_MS * 2)
  vi.useRealTimers()
})

describe('the models in the menu of the AI', () => {
  it('come by themselves to a menu already drawn and open', async () => {
    ask.mockResolvedValueOnce(NOTHING).mockResolvedValue(LISTED)
    render(<Menu ai={free} />)
    await pass(0)
    await openMenu()
    expect(text()).toContain(LOOKING)
    await pass(1_000)
    expect(text()).not.toContain(LOOKING)
    expect(text()).toContain('DeepSeek V4.1 Flash')
    expect(text()).toContain('Big Pickle')
  })

  it('are not asked for again while the window is left alone', async () => {
    ask.mockResolvedValueOnce(NOTHING).mockResolvedValue(LISTED)
    render(<Menu ai={free} />)
    await pass(10_000)
    const asked = ask.mock.calls.length
    expect(asked).toBe(2)
    await pass(3_600_000)
    expect(ask).toHaveBeenCalledTimes(asked)
  })

  it('that never come end in what to do, and come when asked for again', async () => {
    ask.mockReturnValue(new Promise(() => {}))
    render(<Menu ai={free} />)
    await pass(0)
    await openMenu()
    await pass(GIVE_UP_MS - 1_000)
    expect(text()).toContain(LOOKING)
    await pass(1_000)
    expect(text()).toMatch(MISSING)
    expect(text()).not.toContain(LOOKING)
    ask.mockResolvedValue(LISTED)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' })))
    await pass(0)
    const params = ask.mock.calls.map((call) => call[2])
    expect(params).toContainEqual({ agent: free.agent, waitForListing: true, relist: true })
    expect(text()).toContain('DeepSeek V4.1 Flash')
  })

  it('that keep failing stop being asked for', async () => {
    ask.mockRejectedValue(new Error('no'))
    render(<Menu ai={free} />)
    await pass(3_600_000)
    expect(ask).toHaveBeenCalledTimes(5)
    await openMenu()
    expect(text()).toMatch(MISSING)
  })

  it('without a free one do not look like a search that goes on', async () => {
    ask.mockResolvedValue({
      origin: 'account',
      models: [{ id: 'opencode/claude-opus-5-6', label: 'Paid', isDefault: true, efforts: [] }]
    })
    render(<Menu ai={free} />)
    await pass(1_000)
    await openMenu()
    expect(text()).toMatch(MISSING)
  })

  it('wait for the program, and are asked for when it arrives', async () => {
    ask.mockResolvedValue(LISTED)
    const { rerender } = render(<Menu ai={free} installed={false} />)
    await pass(1_000)
    expect(ask).not.toHaveBeenCalled()
    rerender(<Menu ai={free} />)
    await pass(0)
    expect(ask).toHaveBeenCalledOnce()
  })

  it.each(['claude', 'chatgpt'] as const)(
    'are asked for right after signing in: %s',
    async (id) => {
      const ai = aiById(id)
      const know = (...accounts: Poe2Account[]): void =>
        act(() => useAccountsState.setState({ state: { accounts, withoutAccount: [] } }))
      ask.mockResolvedValue(NOTHING)
      know()
      const { rerender } = render(<Menu ai={ai} signedIn={false} />)
      await pass(1_000)
      expect(ask).not.toHaveBeenCalled()
      know({ id: 'a', person: 'someone', ai: id, active: true } as Poe2Account)
      rerender(<Menu ai={ai} />)
      await pass(0)
      expect(ask).toHaveBeenCalledOnce()
      // Another account may be offered other models.
      know({ id: 'b', person: 'another', ai: id, active: true } as Poe2Account)
      await pass(0)
      expect(ask).toHaveBeenCalledTimes(2)
    }
  )
})
