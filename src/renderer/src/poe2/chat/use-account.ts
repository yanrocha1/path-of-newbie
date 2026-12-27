import { useEffect, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { withTimeout } from '../../../../shared/concurrency/promise-timeout-fallback'
import {
  activeAccount,
  noteSignIn,
  readAccounts,
  useAccountsState,
  usedPercent
} from '../accounts/accounts-store'
import { cancelSignInByProgram, signInByProgram } from '../accounts/sign-in-by-program'
import { readApiKeys, useApiKeys } from '../api-keys/api-keys-store'
import { providerOfModel } from '../../../../shared/poe2/api-keys/providers'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { ApiKeysState } from '../../../../shared/poe2/api-keys/api-keys'
import type { Poe2AccountsState } from '../../../../shared/poe2/accounts'
import type { AiEntry, AiId } from '../ai/ai-registry'
import type { TextKey } from '../i18n/use-text'
import {
  accountNotice,
  isSignedIn,
  signInOutcome,
  whyNotSend,
  type AccountNotice,
  type SignInState
} from './account-notice'
import type { ProgramRefusal } from './program-refused'

type Known = {
  installed: boolean | null
  /** The program was missing since the app opened: this person is following the step by step. */
  begun: boolean
  refused: ProgramRefusal | null
  signIn: SignInState
}

const UNKNOWN: Known = {
  installed: null,
  begun: false,
  refused: null,
  signIn: 'idle'
}

/** Shared, so the conversation and the preferences show one sign-in. */
const useAccounts = create<Partial<Record<AiId, Known>>>(() => ({}))

function known(id: AiId): Known {
  return useAccounts.getState()[id] ?? UNKNOWN
}

function patch(id: AiId, change: Partial<Known>): void {
  const next = { ...known(id), ...change }
  useAccounts.setState({ [id]: { ...next, begun: next.begun || next.installed === false } })
}

/** Looks again on disk: the player may have installed the program with the app open. */
export async function checkInstalled(ai: AiEntry): Promise<boolean> {
  const { agents } = await window.api.preflight.refreshAgents({ userInitiated: true })
  const installed = agents.includes(ai.agent)
  patch(ai.id, { installed })
  return installed
}

/** Found at some moment since the app opened, and not missing in the last look that ended. */
export const isKnownInstalled = (ai: AiEntry): boolean => known(ai.id).installed === true

/** The host refused the AI's program; asked again only when the person presses the notice's button. */
export function programRefused(ai: AiEntry, refused: ProgramRefusal): void {
  patch(ai.id, { refused })
}

/** A light look, for asking every few seconds: it starts no shell, unlike `checkInstalled`. */
async function noticeProgress(ai: AiEntry): Promise<void> {
  const { installed } = known(ai.id)
  if (!installed) {
    const found = (await window.api.preflight.detectAgents({ userInitiated: true })).includes(
      ai.agent
    )
    if (found) {
      patch(ai.id, { installed: true })
    }
  } else if (loginOf(ai.id).signedIn !== true) {
    await readLogin(ai)
    // They got in some other way, so an earlier attempt that failed no longer matters.
    if (loginOf(ai.id).signedIn && known(ai.id).signIn !== 'connecting') {
      patch(ai.id, { signIn: 'idle' })
    }
  }
}

const NOTICE_EVERY_MS = 4_000

/** While the guide is open the person needs no "check again": the app sees the program or the login. */
export function useNoticedProgress(ai: AiEntry, waiting: boolean): void {
  useEffect(() => {
    if (!waiting) {
      return
    }
    let looking = false
    const look = async (): Promise<void> => {
      if (looking || document.hidden) {
        return
      }
      looking = true
      try {
        await noticeProgress(ai)
      } catch (error) {
        console.error('[poe2] account check failed', error)
      } finally {
        looking = false
      }
    }
    const timer = setInterval(() => void look(), NOTICE_EVERY_MS)
    const returned = (): void => void refresh(ai)
    window.addEventListener('focus', returned)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', returned)
    }
  }, [ai, waiting])
}

/** What the app knows of the login in use, from the accounts every screen shows. */
function loginOf(id: AiId): { signedIn: boolean | null; expired: boolean } {
  const { state } = useAccountsState.getState()
  return id === 'key'
    ? keyLogin(useApiKeys.getState().state, usePoe2Preferences.getState().aiOptions.key?.model)
    : loginIn(state, id)
}

/** With a key of one's own, being in is having the key and the model it pays for. */
function keyLogin(
  keys: ApiKeysState | null,
  model: string | undefined
): { signedIn: boolean | null; expired: boolean } {
  return {
    signedIn: keys && keys.active !== null && providerOfModel(model) === keys.active,
    expired: false
  }
}

function loginIn(
  state: Poe2AccountsState | null,
  id: AiId
): { signedIn: boolean | null; expired: boolean } {
  const active = activeAccount(state, id)
  return {
    signedIn: active ? true : state?.withoutAccount.some((ai) => ai === id) ? false : null,
    expired: active?.needsSignIn === true
  }
}

async function readLogin(ai: AiEntry): Promise<void> {
  if (ai.account === 'free') {
    return
  }
  await (ai.account === 'key' ? readApiKeys() : readAccounts())
}

/** A look that takes longer than this never answers, and must not keep the next one from beginning. */
const LOOK_WAITS_MS = 45_000

const refreshing = new Map<AiId, Promise<void>>()

/** Every place that shows the account shares one check. */
function refresh(ai: AiEntry): Promise<void> {
  const running = refreshing.get(ai.id)
  if (running) {
    return running
  }
  const check = withTimeout(readFacts(ai), LOOK_WAITS_MS, undefined).finally(() =>
    refreshing.delete(ai.id)
  )
  refreshing.set(ai.id, check)
  return check
}

async function readFacts(ai: AiEntry): Promise<void> {
  const results = await Promise.allSettled([checkInstalled(ai), readLogin(ai)])
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('[poe2] account check failed', result.reason)
    }
  }
}

/** Sign-in runs in the AI's official program; the app never sees the password. */
async function connect(
  ai: AiEntry,
  accountId = activeAccount(useAccountsState.getState().state, ai.id)?.id ?? null
): Promise<void> {
  if (ai.account === 'free' || ai.account === 'key' || known(ai.id).signIn === 'connecting') {
    return
  }
  patch(ai.id, { signIn: 'connecting' })
  try {
    await signInByProgram(ai, accountId)
    // Read first, or the screen would ask them to sign in once more for a moment.
    await readLogin(ai)
    noteSignIn(ai.id)
    patch(ai.id, { signIn: 'idle' })
  } catch (error) {
    const outcome = signInOutcome(error)
    if (outcome === 'cancelled' && loginOf(ai.id).signedIn) {
      // They changed their mind over an account that goes on in use: nothing is missing.
      patch(ai.id, { signIn: 'idle' })
      return
    }
    patch(
      ai.id,
      outcome === 'notInstalled'
        ? { signIn: 'idle', installed: false }
        : outcome === 'outdated'
          ? { signIn: 'idle', refused: 'outdated' }
          : { signIn: outcome }
    )
    return
  }
  await refresh(ai)
}

function subscribeOnline(changed: () => void): () => void {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine)
}

export type Account = {
  notice: AccountNotice
  installed: boolean | null
  begun: boolean
  signedIn: boolean
  /** Why a message cannot go yet; null when it can. */
  blocked: TextKey | null
  connect: () => void
  /** Another account, or one of the saved ones again. */
  connectTo: (accountId: string | null) => void
  cancel: () => void
  checkAgain: () => void
}

export function useAccount(ai: AiEntry): Account {
  const facts = useAccounts((state) => state[ai.id]) ?? UNKNOWN
  const online = useOnline()
  const state = useAccountsState((store) => store.state)
  const keys = useApiKeys((store) => store.state)
  const keyModel = usePoe2Preferences((store) => store.aiOptions.key?.model)
  useEffect(() => void refresh(ai), [ai])
  const now = {
    ...facts,
    ...(ai.account === 'key' ? keyLogin(keys, keyModel) : loginIn(state, ai.id)),
    online,
    usedPercent: usedPercent(activeAccount(state, ai.id))
  }
  const notice = accountNotice(now)
  const blocked = whyNotSend(notice, online)
  return {
    notice,
    installed: facts.installed,
    begun: facts.begun,
    signedIn: ai.account === 'free' || isSignedIn(now),
    blocked: ai.account === 'key' && blocked === 'waitAccount' ? 'keyWait' : blocked,
    connect: () => void connect(ai),
    connectTo: (accountId) => void connect(ai, accountId),
    cancel: () => void cancelSignInByProgram(ai),
    checkAgain: () => {
      patch(ai.id, { refused: null })
      void refresh(ai)
    }
  }
}
