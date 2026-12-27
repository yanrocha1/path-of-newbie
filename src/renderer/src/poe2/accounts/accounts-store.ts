import { useMemo } from 'react'
import { create } from 'zustand'
import {
  POE2_LIMIT_WINDOWS,
  type Poe2Account,
  type Poe2AccountsState,
  type Poe2LimitWindow
} from '../../../../shared/poe2/accounts'
import { NO_ACCOUNT } from '../../../../shared/poe2/windows/question'
import type { AiEntry, AiId } from '../ai/ai-registry'
import { useApiKeys } from '../api-keys/api-keys-store'

/** Null until the first answer. Every screen shows this one state. */
export const useAccountsState = create<{ state: Poe2AccountsState | null }>(() => ({ state: null }))

let stopFollowing: (() => void) | null = null
let changes = 0

/** Asks again and waits: afterwards the store holds what the app knows now. */
export async function readAccounts(): Promise<void> {
  stopFollowing ??= window.api.poe2Accounts.onChanged((state) => {
    changes += 1
    useAccountsState.setState({ state })
  })
  const before = changes
  const state = await window.api.poe2Accounts.get()
  // A change told meanwhile is newer than this answer.
  if (changes === before) {
    useAccountsState.setState({ state })
  }
}

/** For tests: the next one starts with nothing known. */
export function forgetAccounts(): void {
  stopFollowing?.()
  stopFollowing = null
  useAccountsState.setState({ state: null })
}

export function activeAccount(state: Poe2AccountsState | null, ai: AiId): Poe2Account | null {
  return state?.accounts.find((account) => account.ai === ai && account.active) ?? null
}

/** The account in use of that AI, or null. */
export function useActiveAccount(ai: AiEntry): Poe2Account | null {
  return useAccountsState(({ state }) => activeAccount(state, ai.id))
}

function answersTo(state: Poe2AccountsState | null, ai: AiEntry): string | null {
  return ai.account === 'free'
    ? 'free'
    : state && (activeAccount(state, ai.id)?.person ?? NO_ACCOUNT)
}

/** Who that AI answers to now, as a mark that stays when the same person signs in again. Null while
 *  it is not known. */
export function useAnswersTo(ai: AiEntry): string | null {
  const account = useAccountsState(({ state }) => answersTo(state, ai))
  const whoseKey = useApiKeys(({ state }) => state?.active ?? null)
  return ai.account === 'key' ? whoseKey : account
}

const useSignIns = create<Partial<Record<AiId, number>>>(() => ({}))

/** The same person may sign in again over a login that was no longer good: only this tells. */
export function noteSignIn(ai: AiId): void {
  useSignIns.setState((all) => ({ [ai]: (all[ai] ?? 0) + 1 }))
}

/** How many times somebody signed in to that AI here; null while nobody is, or it asks for it. */
export function useSignInsOf(ai: AiEntry): number | null {
  const count = useSignIns((all) => all[ai.id] ?? 0)
  const active = useActiveAccount(ai)
  return ai.account === 'free' || ai.account === 'key' || (active && !active.needsSignIn)
    ? count
    : null
}

let changing = 0

/** Puts that account in use. Only ever after the person's click. */
export async function changeAccount(id: string): Promise<void> {
  changing += 1
  try {
    await window.api.poe2Accounts.select(id)
  } finally {
    changing -= 1
  }
}

/** Whether what is meant for `mark` may leave now. It asks where the accounts are kept: a change may
 *  be under way, or not told here yet. */
export async function stillAnswersTo(ai: AiEntry, mark: string | null): Promise<boolean> {
  if (mark === null || ai.account === 'free' || ai.account === 'key') {
    return true
  }
  await readAccounts().catch((error: unknown) =>
    console.error('[poe2] the accounts were not read', error)
  )
  return changing === 0 && answersTo(useAccountsState.getState().state, ai) === mark
}

const NONE: readonly Poe2Account[] = []

export function useAccountsOf(ai: AiEntry): readonly Poe2Account[] {
  const all = useAccountsState(({ state }) => state?.accounts ?? NONE)
  return useMemo(() => all.filter((account) => account.ai === ai.id), [all, ai.id])
}

/** What a change of account does to the open conversation, in one line. */
export function switchNotice(
  ai: AiId
): 'accountSwitchedChatgpt' | 'accountSwitchedClaude' | 'accountSwitchedGemini' {
  return ai === 'chatgpt'
    ? 'accountSwitchedChatgpt'
    : ai === 'gemini'
      ? 'accountSwitchedGemini'
      : 'accountSwitchedClaude'
}

/** The windows whose numbers still hold: one that already started over tells nothing of now. */
function standing(account: Poe2Account | null, now: number): Poe2LimitWindow[] {
  return POE2_LIMIT_WINDOWS.flatMap((name) => {
    const window = account?.limits[name]
    return window && (window.resetsAt === null || window.resetsAt > now) ? [window] : []
  })
}

/** How much of the tightest known window is used, or null when the AI told nothing. */
export function usedPercent(account: Poe2Account | null, now = Date.now()): number | null {
  const known = standing(account, now).flatMap(({ usedPercent: used }) =>
    used === null ? [] : [used]
  )
  return known.length > 0 ? Math.max(...known) : null
}

/** When a used-up account may answer again: the last of its used-up windows. Null when not told. */
export function availableAt(account: Poe2Account | null, now = Date.now()): number | null {
  const ended = standing(account, now).filter(({ usedPercent: used }) => (used ?? 0) >= 100)
  return ended.length > 0 && ended.every(({ resetsAt }) => resetsAt !== null)
    ? Math.max(...ended.map(({ resetsAt }) => resetsAt ?? 0))
    : null
}
