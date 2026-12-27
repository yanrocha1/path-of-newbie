import { describe, expect, it, vi } from 'vitest'
import type { Poe2AccountsState } from '../../../shared/poe2/accounts'
import type { AccountReading } from './account-reading'
import { Poe2Accounts, type AccountsOfAi, type SavedAccount } from './poe2-accounts'

const NOBODY: AccountReading = {
  signedIn: false,
  email: null,
  plan: null,
  fiveHours: null,
  week: null
}
const HALF: AccountReading = {
  signedIn: true,
  email: 'one@example.com',
  plan: 'pro',
  fiveHours: { usedPercent: 50, resetsAt: 9 },
  week: null
}

function saved(id: string, change: Partial<SavedAccount> = {}): SavedAccount {
  return {
    id,
    person: `mark-of-${id}`,
    home: `C:\\${id}`,
    email: `${id}@example.com`,
    nickname: null,
    needsSignIn: false,
    signedInAt: 1,
    ...change
  }
}

function setup(accounts: SavedAccount[] = [], activeId: string | null = null) {
  const claude = { accounts, activeId }
  const ai = (list: { accounts: SavedAccount[]; activeId: string | null }) => ({
    list: vi.fn(async () => list),
    select: vi.fn(async (id: string) => {
      list.activeId = id
    }),
    rename: vi.fn(),
    remove: vi.fn(async (id: string) => {
      list.accounts = list.accounts.filter((account) => account.id !== id)
    }),
    read: vi.fn<AccountsOfAi['read']>(async () => NOBODY)
  })
  const ais = {
    claude: ai(claude),
    chatgpt: ai({ accounts: [], activeId: null }),
    gemini: ai({ accounts: [], activeId: null })
  }
  const changed = vi.fn<(state: Poe2AccountsState) => void>()
  const service = new Poe2Accounts(ais, changed, () => 1000)
  const settled = async (): Promise<Poe2AccountsState> => {
    await service.get()
    await vi.waitFor(async () => {
      const { accounts } = await service.get()
      expect(accounts.every((account) => account.limits.state !== 'reading')).toBe(true)
      expect(ais.claude.read).toHaveBeenCalled()
    })
    await new Promise((done) => setTimeout(done))
    return service.get()
  }
  return { ...ais, list: claude, service, changed, settled }
}

describe('Poe2Accounts', () => {
  it('answers at once and reads only the account in use, in its own folder', async () => {
    const { claude, service, settled } = setup([saved('one'), saved('two')], 'one')
    claude.read.mockResolvedValue(HALF)
    const first = await service.get()
    expect(first.accounts.map((account) => account.limits.state)).toEqual(['reading', 'unknown'])
    const { accounts } = await settled()
    expect(claude.read.mock.calls).toEqual([['C:\\one']])
    expect(accounts[0]).toMatchObject({
      active: true,
      plan: 'pro',
      limits: { fiveHours: { usedPercent: 50 }, week: null, readAt: 1000, state: 'ok' }
    })
    expect(accounts[1]).toMatchObject({ active: false, plan: null, limits: { readAt: null } })
  })

  it('never changes account by itself when a limit runs out', async () => {
    const { claude, service, settled } = setup([saved('one'), saved('two')], 'one')
    claude.read.mockResolvedValue({ ...HALF, fiveHours: { usedPercent: 100, resetsAt: 9 } })
    await settled()
    await service.refreshLimits()
    expect(claude.select).not.toHaveBeenCalled()
    await service.select('two')
    expect(claude.select.mock.calls).toEqual([['two']])
  })

  it('keeps the last numbers when only the limits could not be read', async () => {
    const { claude, service, settled } = setup([saved('one')], 'one')
    claude.read.mockResolvedValueOnce(HALF).mockResolvedValueOnce({
      ...HALF,
      plan: null,
      fiveHours: null,
      limitsFailed: true
    })
    await settled()
    await service.refreshLimits()
    expect((await service.get()).accounts[0]).toMatchObject({
      plan: 'pro',
      needsSignIn: false,
      limits: { fiveHours: { usedPercent: 50 }, readAt: 1000, state: 'failed' }
    })
  })

  it('never reads or uses an account of a test version', async () => {
    const { claude, service } = setup([saved('one', { old: true })])
    expect((await service.get()).accounts[0]).toMatchObject({ old: true, needsSignIn: true })
    await service.refreshLimits('one')
    await expect(service.select('one')).rejects.toThrow('signed in to again')
    expect(claude.read).not.toHaveBeenCalled()
    expect(claude.select).not.toHaveBeenCalled()
  })

  it('keeps the last numbers, with their time, when a reading fails', async () => {
    const { claude, service, settled } = setup([saved('one')], 'one')
    claude.read.mockResolvedValueOnce(HALF).mockRejectedValueOnce(new Error('no'))
    await settled()
    await service.refreshLimits('one')
    expect((await service.get()).accounts[0].limits).toEqual({
      fiveHours: HALF.fiveHours,
      week: null,
      readAt: 1000,
      state: 'failed'
    })
  })

  it('drops the numbers of an earlier sign-in', async () => {
    const { claude, list, service, settled } = setup([saved('one')], 'one')
    claude.read.mockResolvedValueOnce(HALF)
    await settled()
    list.accounts = [saved('one', { signedInAt: 2 })]
    expect((await service.get()).accounts[0].limits.fiveHours).toBeNull()
    expect(claude.read).toHaveBeenCalledTimes(2)
  })

  it('says which AIs have no account in use, and opens no program for them', async () => {
    const { claude, chatgpt, service } = setup([saved('one')])
    expect(await service.get()).toMatchObject({
      accounts: [{ id: 'one', active: false }],
      withoutAccount: ['chatgpt', 'claude', 'gemini']
    })
    await service.refreshLimits()
    expect(claude.read).not.toHaveBeenCalled()
    expect(chatgpt.read).not.toHaveBeenCalled()
  })

  it('says an account needs a sign-in when its program holds none', async () => {
    const { settled } = setup([saved('one')], 'one')
    expect((await settled()).accounts[0].needsSignIn).toBe(true)
  })

  it('refuses an account it does not know', async () => {
    await expect(setup().service.select('other')).rejects.toThrow('no longer exists')
  })
})
