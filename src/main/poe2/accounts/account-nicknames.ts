import type { ManagedAccountNameSettings } from '../../../shared/agent-accounts/managed-account-display-names'

/** Every name the person gave a saved account. */
export function accountNicknames(settings: ManagedAccountNameSettings): string[] {
  return Object.values(settings.managedAccountDisplayNames ?? {}).flatMap((names) =>
    Object.values(names)
  )
}
