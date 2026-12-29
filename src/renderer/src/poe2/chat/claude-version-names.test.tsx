// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { SessionOptionsSurface } from '../../../../shared/native-chat/input/native-chat-session-options'
import type { Poe2Account } from '../../../../shared/poe2/accounts'
import type { ClaudeVersions } from '../../../../shared/poe2/claude-versions'
import { forgetAccounts, useAccountsState } from '../accounts/accounts-store'
import { aiById } from '../ai/ai-registry'
import { rememberAiOption, updatePreferences } from '../preferences/preferences-store'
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

const LATER = 'a versão aparece depois da primeira resposta'
const OPUS: ClaudeVersions = { usual: { opus: 'claude-opus-5-6' }, fast: {}, chats: {} }
const claude = aiById('claude')
let sent: Record<string, string> = {}
const setOption = vi.fn<SessionOptionsSurface['setOption']>(async () => ({ snapshot: [] }))

function Menu({ sessionId }: { sessionId?: string }): React.JSX.Element {
  const options = useLaunchOptions(claude, { installed: true, signedIn: true })
  sent = options.launchOptions
  return (
    <TooltipProvider>
      <OptionPickers
        ai={claude}
        surface={sessionId ? { ...options.surface, setOption } : options.surface}
        snapshot={options.snapshot}
        sessionId={sessionId}
        isWorking={false}
        focusComposer={() => {}}
      />
    </TooltipProvider>
  )
}

/** The search for the list fails, as it always does with the login kept closed. */
async function menu(picks: Record<string, string>, sessionId?: string): Promise<void> {
  Object.entries(picks).forEach(([id, value]) => rememberAiOption('claude', id, value))
  render(<Menu sessionId={sessionId} />)
  await act(async () => void (await vi.advanceTimersByTimeAsync(GIVE_UP_MS)))
}
const account = (person: string, active: boolean, versions?: ClaudeVersions): Poe2Account => ({
  id: person,
  person,
  ai: 'claude',
  active,
  versions,
  name: person,
  email: null,
  plan: null,
  needsSignIn: false,
  old: false,
  limits: { fiveHours: null, week: null, readAt: null, state: 'unknown' }
})
const accounts = (...all: Poe2Account[]): void =>
  act(() => useAccountsState.setState({ state: { accounts: all, withoutAccount: [] } }))
const button = (): string => screen.getAllByRole('button')[0]!.textContent ?? ''
const open = (): Promise<void> =>
  act(async () => void fireEvent.click(screen.getAllByRole('button')[0]!))
const rows = (): (string | null)[] =>
  screen
    .getAllByRole('option')
    .map((row) => row.textContent)
    .slice(0, 5)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('api', { app: {} })
  updatePreferences({ language: 'pt', ai: 'claude', aiOptions: {} })
  useModelLists.setState({}, true)
  setOption.mockClear()
  ask.mockReset().mockRejectedValue(new Error('Claude login renewal is due'))
})
afterEach(async () => {
  cleanup()
  act(forgetAccounts)
  await vi.advanceTimersByTimeAsync(GIVE_UP_MS * 2)
  vi.useRealTimers()
})

it('names the versions Claude told when its list cannot be searched, and sends the family', async () => {
  accounts(account('one', true, OPUS))
  await menu({ model: 'opus', effort: 'high' })
  expect(button()).toMatch(/^Opus 5\.6/)
  await open()
  const shown = rows()
  expect(shown).toContain('Opus 5.6')
  expect(shown).toContain(`Sonnet${LATER}`)
  expect(sent).toEqual({ model: 'opus', effort: 'high' })
})

it('says only the family, and when the version comes, while Claude has told nothing', async () => {
  accounts(account('one', true))
  await menu({ model: 'opus' })
  expect(button()).toMatch(/^Opus(?! \d)/)
  await open()
  expect(rows()).toContain(`Opus${LATER}`)
})

it('changes the name by itself when the version or the account changes', async () => {
  accounts(account('one', true, OPUS), account('two', false))
  await menu({ model: 'opus' })
  const newer = { ...OPUS, usual: { opus: 'claude-opus-5-7' } }
  accounts(account('one', true, newer), account('two', false))
  expect(button()).toMatch(/^Opus 5\.7/)
  accounts(account('one', false, newer), account('two', true))
  expect(button()).toMatch(/^Opus(?! \d)/)
  expect(sent.model).toBe('opus')
})

it('leaves an older pinned version as it is, beside the family with the newest', async () => {
  accounts(account('one', true, OPUS))
  await menu({ model: 'claude-opus-4-6' })
  expect(button()).toMatch(/^Opus 4\.6/)
  await open()
  expect(rows()).toEqual(expect.arrayContaining(['Opus 5.6', 'Opus 4.6']))
  expect(sent.model).toBe('claude-opus-4-6')
})

it('offers the family again beside a pinned version that is no longer the newest', async () => {
  accounts(account('one', true, { ...OPUS, usual: { opus: 'claude-opus-5-7' } }))
  await menu({ model: 'claude-opus-5-6' })
  await open()
  await act(async () => void fireEvent.click(screen.getByText('Opus 5.7')))
  expect(sent.model).toBe('opus')
  expect(button()).toMatch(/^Opus 5\.7/)
})

it('goes by the last answer of the open conversation, and not by another one', async () => {
  const chats = { mine: { picked: 'opus', isFast: false, model: 'claude-opus-5-5' } }
  accounts(account('one', true, { ...OPUS, chats }))
  await menu({ model: 'opus' }, 'mine')
  expect(button()).toMatch(/^Opus 5\.5/)
  cleanup()
  await menu({ model: 'opus' }, 'other')
  expect(button()).toMatch(/^Opus 5\.6/)
})

it('does not take the version without Fast for the one with it', async () => {
  accounts(account('one', true, OPUS))
  await menu({ model: 'opus', fastMode: 'true' })
  expect(button()).toMatch(/^Opus(?! \d)/)
  accounts(account('one', true, { ...OPUS, fast: { opus: 'claude-opus-5-5' } }))
  expect(button()).toMatch(/^Opus 5\.5/)
  expect(sent).toMatchObject({ model: 'opus', fastMode: 'true' })
})

it('changes model, effort and Fast in the open conversation by the names Claude knows', async () => {
  accounts(account('one', true, { ...OPUS, usual: { ...OPUS.usual, sonnet: 'claude-sonnet-5-6' } }))
  await menu({ model: 'opus', effort: 'high' }, 'mine')
  await open()
  // Orca keeps a disabled one behind, for the room it takes.
  const fast = screen.getAllByRole<HTMLButtonElement>('button', { name: /^Fast/ })
  await act(async () => void fireEvent.click(fast.find(({ disabled }) => !disabled)!))
  await act(async () => void fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' }))
  await act(async () => void fireEvent.click(screen.getByText('Sonnet 5.6')))
  expect(setOption.mock.calls).toEqual([
    ['fastMode', true],
    ['effort', 'xhigh'],
    ['model', 'sonnet']
  ])
})
