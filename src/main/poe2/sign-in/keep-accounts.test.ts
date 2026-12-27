import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { signInKeepingAccounts } from './keep-accounts'
import { noteUnfinishedSignIn, tidyUnfinishedSignIns } from './unfinished-sign-in'

type Account = { id: string; email: string; displayName?: string }

function keeping(accounts: Account[], active: string | null, entering: Account) {
  let state = { accounts, activeAccountId: active }
  const keeper = {
    list: () => state,
    add: vi.fn(async () => (state = { ...state, accounts: [entering, ...state.accounts] })),
    select: vi.fn(async (id: string) => (state = { ...state, activeAccountId: id })),
    rename: vi.fn(
      (id: string, displayName: string) =>
        (state = {
          ...state,
          accounts: state.accounts.map((entry) =>
            entry.id === id ? { ...entry, displayName } : entry
          )
        })
    ),
    remove: vi.fn(
      async (id: string) =>
        (state = { ...state, accounts: state.accounts.filter((entry) => entry.id !== id) })
    ),
    same: (one: Account, other: Account) => one.email === other.email,
    tidy: vi.fn(async () => {})
  }
  return keeper
}

const ANA = { id: 'ana', email: 'ana@example.com', displayName: 'Casa' }
const BIA = { id: 'bia', email: 'bia@example.com' }

describe('signing in', () => {
  it('uses the first account', async () => {
    const state = await signInKeepingAccounts(keeping([], null, ANA), null)
    expect(state).toEqual({ accounts: [ANA], activeAccountId: 'ana' })
  })

  it('adds a second account beside the one in use', async () => {
    const keeper = keeping([ANA], 'ana', BIA)
    expect(await signInKeepingAccounts(keeper, null)).toEqual({
      accounts: [BIA, ANA],
      activeAccountId: 'ana'
    })
    expect(keeper.remove).not.toHaveBeenCalled()
  })

  it('renews the same account, with its nickname and place', async () => {
    const again = { id: 'ana2', email: ANA.email }
    expect(await signInKeepingAccounts(keeping([ANA, BIA], 'ana', again), 'ana')).toEqual({
      accounts: [{ ...again, displayName: 'Casa' }, BIA],
      activeAccountId: 'ana2'
    })
  })

  it('keeps the older account when another person signs in instead', async () => {
    const keeper = keeping([ANA], 'ana', BIA)
    expect(await signInKeepingAccounts(keeper, 'ana')).toEqual({
      accounts: [BIA, ANA],
      activeAccountId: 'bia'
    })
    expect(keeper.remove).not.toHaveBeenCalled()
  })

  it('changes nothing when the sign-in fails, and tidies up', async () => {
    const keeper = keeping([ANA], 'ana', BIA)
    keeper.add.mockRejectedValue(new Error('cancelled'))
    await expect(signInKeepingAccounts(keeper, 'ana')).rejects.toThrow('cancelled')
    expect(keeper.list()).toEqual({ accounts: [ANA], activeAccountId: 'ana' })
    expect(keeper.tidy).toHaveBeenCalledOnce()
  })
})

describe('a sign-in the app did not see the end of', () => {
  const roots: string[] = []
  afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })))

  it('leaves no folder, and touches no other', async () => {
    const root = mkdtempSync(join(tmpdir(), 'poe2-entrada-'))
    roots.push(root)
    const id = (last: number) => `00000000-0000-4000-8000-00000000000${last}`
    const folder = (name: string, noted: boolean) => {
      const home = join(root, name, 'home')
      mkdirSync(home, { recursive: true })
      writeFileSync(join(home, 'x'), 'x')
      if (noted) {
        noteUnfinishedSignIn(home)
      }
    }
    folder(id(1), true)
    folder(id(2), true)
    folder(id(3), false)
    folder('outra-coisa', true)
    const remove = vi.fn(async (_id: string, home: string) => rmSync(home, { recursive: true }))
    const tidy = () => tidyUnfinishedSignIns({ root, isSaved: (name) => name === id(2), remove })
    await tidy()
    expect(existsSync(join(root, id(1)))).toBe(false)
    expect(
      [id(2), id(3), 'outra-coisa'].map((name) => existsSync(join(root, name, 'home')))
    ).toEqual([true, true, true])
    await tidy()
    expect(remove).toHaveBeenCalledOnce()
  })
})
