import type { AiEntry } from '../ai/ai-registry'

/** Main keeps every other account and puts this one in use when none was, or when it is the same. */
export async function signInByProgram(ai: AiEntry, accountId: string | null): Promise<void> {
  if (ai.account === 'antigravity') {
    // Its program keeps one account: another takes the place of this one.
    await window.api.poe2Antigravity.signIn()
    return
  }
  const accounts = ai.account === 'claude' ? window.api.claudeAccounts : window.api.codexAccounts
  await (accountId ? accounts.reauthenticate({ accountId }) : accounts.add())
}

export async function cancelSignInByProgram(ai: AiEntry): Promise<void> {
  if (ai.account === 'antigravity') {
    await window.api.poe2Antigravity.cancel()
  } else if (ai.account !== 'free' && ai.account !== 'key') {
    const accounts = ai.account === 'claude' ? window.api.claudeAccounts : window.api.codexAccounts
    await accounts.cancelPendingLogin()
  }
}
