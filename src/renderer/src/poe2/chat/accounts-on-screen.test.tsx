// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Poe2Account } from '../../../../shared/poe2/accounts'
import { NativeChatQueuedMessageList } from '@/components/native-chat/queue/NativeChatQueuedMessageList'
import { TooltipProvider } from '@/components/ui/tooltip'
import { forgetAccounts, useAccountsState } from '../accounts/accounts-store'
import { aiById } from '../ai/ai-registry'
import { updatePreferences } from '../preferences/preferences-store'
import { AccountsPage } from '../settings/pages/AccountsPage'
import { AccountConnect } from './AccountConnect'
import { AccountStep } from './AccountStep'
import { AnswerFailed } from './AnswerFailed'
import { ChatActionsContext } from './chat-actions'
import { CompanionSurface } from './companion-surface'
import type { Account } from './use-account'

const facts = vi.hoisted(() => ({
  notice: 'none' as string,
  connect: vi.fn(),
  connectTo: vi.fn()
}))
vi.mock('./use-account', () => ({
  useOnline: () => true,
  checkInstalled: vi.fn(async () => true),
  useNoticedProgress: () => {},
  useAccount: () => ({ ...facts, installed: true, signedIn: true, begun: false, blocked: false })
}))
vi.mock('../ai/use-program-download', () => ({
  useProgramDownload: () => ({
    download: { kind: 'idle', problem: null },
    usesOwnCopy: false,
    start: vi.fn(async () => {}),
    cancel: vi.fn()
  })
}))
vi.mock('../report/ReportProblemButton', () => ({ ReportProblemButton: () => null }))

const claude = aiById('claude')
const BACK = Date.now() + 3 * 3_600_000
const select = vi.fn(async () => {})

function account(id: string, change: Partial<Poe2Account> = {}): Poe2Account {
  return {
    id,
    person: 'someone',
    ai: 'claude',
    name: `${id}@example.com`,
    email: null,
    plan: 'pro',
    active: false,
    needsSignIn: false,
    old: false,
    limits: { fiveHours: null, week: null, readAt: null, state: 'unknown' },
    ...change
  }
}
const usedUp: Partial<Poe2Account> = {
  active: true,
  limits: {
    fiveHours: { usedPercent: 100, resetsAt: BACK },
    week: { usedPercent: 40, resetsAt: BACK + 9e8 },
    readAt: Date.now(),
    state: 'ok'
  }
}
const know = (...accounts: Poe2Account[]): void =>
  useAccountsState.setState({ state: { accounts, withoutAccount: [] } })
const text = (): string => document.body.textContent ?? ''

beforeEach(() => {
  facts.notice = 'none'
  updatePreferences({ language: 'pt', ai: 'claude' })
  vi.stubGlobal('api', { ...window.api, poe2Accounts: { select, refreshLimits: vi.fn() } })
})
afterEach(() => {
  cleanup()
  act(forgetAccounts)
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('asking to sign in', () => {
  const step = (): void => {
    const signIn = { ...facts, notice: 'signedOut' } as unknown as Account
    render(<AccountStep ai={claude} account={signIn} />)
  }

  it('explains it to who already uses the AI on this PC', () => {
    know()
    step()
    expect(text()).toContain('conta própria, só dele')
    expect(text()).toContain('Entre uma vez aqui')
  })

  it('explains it to who comes from a test version, and does not offer the old account', () => {
    know(account('velha', { old: true, needsSignIn: true }))
    step()
    expect(text()).toContain('Agora o app usa uma conta própria, só dele')
    expect(screen.queryByRole('button', { name: /velha/ })).toBeNull()
  })

  it('offers the accounts already saved, and changes only on the click', async () => {
    know(account('outra'))
    step()
    expect(select).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /outra@example/ })))
    expect(select).toHaveBeenCalledExactlyOnceWith('outra')
  })
})

describe('signing in with a conversation open', () => {
  const missing = (welcome: boolean): void => {
    facts.notice = 'signedOut'
    render(<AccountConnect ai={claude} welcome={welcome} onChooseAi={vi.fn()} />)
  }

  it('takes one line and its button, and leaves the steps to a new conversation', () => {
    know()
    missing(false)
    expect(document.querySelector('.guide')).toBeNull()
    expect(text()).toBe(
      'Entre na sua conta do Claude para continuar esta conversa.Entrar na conta do Claude'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Entrar na conta do Claude' }))
    expect(facts.connect).toHaveBeenCalledOnce()
    cleanup()
    missing(true)
    expect(document.querySelector('.guide')).not.toBeNull()
  })

  it('still says why to who comes from a test version, and offers the saved accounts', () => {
    know(account('velha', { old: true, needsSignIn: true }), account('outra'))
    missing(false)
    expect(text()).toContain('Agora o app usa uma conta só dele')
    expect(screen.getByRole('button', { name: /outra@example/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /velha/ })).toBeNull()
  })
})

describe('an answer that cannot go on', () => {
  it('says the history is in another account and offers to go on with a summary', () => {
    const followUp = vi.fn()
    know(account('nova', { active: true }))
    render(
      <ChatActionsContext
        value={{ setUpAi() {}, startNew() {}, followUp, reading: null, face: 'newbie' }}
      >
        <AnswerFailed
          kind="historyInOtherAccount"
          words="This chat's history is in another Claude account"
          resetsAt={undefined}
          onChooseAi={vi.fn()}
        />
      </ChatActionsContext>
    )
    expect(text()).toContain('ficou em outra conta do Claude')
    expect(text()).not.toMatch(/envie de novo/i)
    fireEvent.click(screen.getByRole('button', { name: 'Continuar com um resumo' }))
    expect(followUp).toHaveBeenCalledOnce()
  })
})

describe('questions that came back', () => {
  const surface = {
    Composer: () => null,
    AnswerFailed: () => null,
    Thinking: () => null,
    AnswerLine: () => null,
    AccessCard: () => null,
    AccessRecord: () => null,
    BuildOffer: () => null,
    SwapOffer: () => null,
    AtlasOffer: () => null
  }
  const came = (kind: 'historyInOtherAccount' | 'usageLimitReached'): void => {
    const cards = ['E agora?', 'E depois?'].map((words, position) => ({
      messageId: `m${position}`,
      position,
      text: words,
      state: 'returned' as const,
      hold: 'returned' as const,
      returnedReason: 'refused',
      returnedRejection: { kind }
    }))
    const nothing = vi.fn(async () => {})
    const done = vi.fn(async () => true)
    render(
      <CompanionSurface value={surface}>
        <TooltipProvider>
          <NativeChatQueuedMessageList
            controller={{
              cards,
              queueCapable: true,
              holds: () => false,
              agentMail: [],
              agentMailEditable: () => false,
              mailLeads: false,
              stopping: false,
              clearCapable: true,
              pause: null,
              resume: done,
              clear: done,
              queuePending: null,
              pending: () => null,
              steer: nothing,
              remove: nothing,
              editCapable: true,
              editor: undefined,
              edit: nothing,
              steerHead: undefined,
              isWorking: false,
              sendAll: { send: done, block: undefined }
            }}
            chatWorktreeId={null}
          />
        </TooltipProvider>
      </CompanionSurface>
    )
  }
  const sending = (): number =>
    document.querySelectorAll('[data-queued-message-send]').length +
    screen.queryAllByRole('button', { name: /send all/i }).length

  it('are not offered again where sending cannot work, and stay readable', () => {
    came('historyInOtherAccount')
    expect(sending()).toBe(0)
    expect(text()).toContain('E agora?')
  })

  it('are offered again where it can work', () => {
    came('usageLimitReached')
    expect(sending()).toBe(3)
  })
})

describe('a plan used up', () => {
  const both = (
    <>
      <AccountConnect ai={claude} onChooseAi={vi.fn()} />
      <AnswerFailed kind="usageLimitReached" words="limit" resetsAt={BACK} onChooseAi={vi.fn()} />
    </>
  )

  it('is told once, with its return and the saved accounts one click away', async () => {
    facts.notice = 'limitReached'
    know(account('um', usedUp), account('dois'))
    render(both)
    expect(text().match(/acabou por enquanto/g)).toHaveLength(1)
    expect(text()).toContain('Renova: ')
    expect(text()).not.toMatch(/adicion|juntar|somar/i)
    expect(select).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /dois@example/ })))
    expect(select).toHaveBeenCalledExactlyOnceWith('dois')
  })

  it('follows the account in use, also when it was changed elsewhere', () => {
    know(account('um', usedUp), account('dois'))
    render(both)
    expect(screen.getByRole('button', { name: /dois@example/ })).toBeTruthy()
    act(() => know(account('um', { ...usedUp, active: false }), account('dois', { active: true })))
    expect(screen.queryByRole('button', { name: /@example/ })).toBeNull()
    expect(text()).toContain('segue em dois@example.com')
    // The one in use has room: nobody has to wait, nor change the AI.
    expect(text()).not.toMatch(/Espere renovar|Renova: /)
    expect(document.querySelector('.answer-failed p')?.textContent).toBe(
      'O uso da outra conta do Claude acabou.'
    )
    expect(screen.queryByRole('button', { name: 'Trocar IA' })).toBeNull()
    act(() => know(account('um', usedUp), account('dois')))
    expect(screen.getByRole('button', { name: /dois@example/ })).toBeTruthy()
  })

  it('still says to wait when the account they changed to also ran out', () => {
    know(account('um', usedUp), account('dois'))
    render(both)
    act(() => know(account('um', { ...usedUp, active: false }), account('dois', usedUp)))
    expect(text()).toContain('Espere renovar')
    expect(text()).toContain('Renova: ')
    expect(text()).not.toContain('segue em')
  })

  it('does not offer another account that also ran out', () => {
    know(account('um', { ...usedUp, active: false }), account('dois', { active: true }))
    render(both)
    expect(screen.queryByRole('button', { name: /@example/ })).toBeNull()
  })

  it('is told above when no answer told it, also with the return and when it was read', () => {
    facts.notice = 'limitReached'
    know(account('um', usedUp), account('dois'))
    render(<AccountConnect ai={claude} onChooseAi={vi.fn()} />)
    expect(text()).toContain('Volta: ')
    expect(text()).toContain('Lido: ')
    expect(screen.getByRole('button', { name: /dois@example/ })).toBeTruthy()
  })
})

describe('the preferences', () => {
  it('say the program is missing and offer it, once the person asked to add an account', () => {
    facts.notice = 'notInstalled'
    know()
    render(<AccountsPage />)
    expect(text()).not.toContain('ainda não está neste PC')
    fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar conta' })[1]!)
    expect(facts.connectTo).toHaveBeenCalledExactlyOnceWith(null)
    expect(screen.getByRole('alert').textContent).toContain('ainda não está neste PC')
    expect(screen.getByRole('button', { name: 'Baixar o programa' })).toBeTruthy()
  })

  it('say what happens to the conversations before an account is removed', () => {
    know(account('um', { active: true }))
    render(<AccountsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Tirar conta' }))
    expect(text()).toContain('Suas conversas ficam no app')
  })
})
