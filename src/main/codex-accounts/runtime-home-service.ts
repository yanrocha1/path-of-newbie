import { loginFilesClosed } from '../../shared/poe2/login-files'
import type { Store } from '../persistence/loading-store/store'
import { CodexRuntimeHomeAuthSync } from './runtime-home/credentials/runtime-home-service-auth-sync'

export class CodexRuntimeHomeService extends CodexRuntimeHomeAuthSync {
  constructor(store: Store) {
    super(store)
    this.safeRecoverInterruptedRuntimeAuthOperation()
    this.safeMigrateLegacySharedAuth()
    this.safeMigrateLegacyManagedState()
    this.safeMigrateLegacyActiveHomePointer()
    this.initializeLastSyncedState()
    this.safeSyncForCurrentSelection()
  }

  // poe2: every account has a folder of its own, so there is no shared login to copy back and forth.
  protected override captureSystemDefaultSnapshot(options: { force: boolean }): void {
    if (!loginFilesClosed()) {
      super.captureSystemDefaultSnapshot(options)
    }
  }

  protected override syncRuntimeAuthWithSystemDefault(): void {
    if (!loginFilesClosed()) {
      super.syncRuntimeAuthWithSystemDefault()
    }
  }

  protected override syncLegacySharedSystemDefaultAuthForRetainedPanes(): void {
    if (!loginFilesClosed()) {
      super.syncLegacySharedSystemDefaultAuthForRetainedPanes()
    }
  }

  protected override restoreSystemDefaultSnapshot(options: { detectExternalLogin: boolean }): void {
    if (!loginFilesClosed()) {
      super.restoreSystemDefaultSnapshot(options)
    }
  }
}
