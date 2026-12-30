import type { Store } from '../../persistence/loading-store/store'
import { accountNicknames } from '../accounts/account-nicknames'
import type { Poe2BuildStore } from '../build/build-store'
import { watchForClosing } from './closed-by-itself'
import { registerPoe2ReportHandlers } from './report-ipc'

/** Says how to forget the reports kept on this PC. */
export function registerPoe2Reports(
  builds: Pick<Poe2BuildStore, 'getCurrent'>,
  store: Pick<Store, 'getSettings'>,
  folder: () => string
): () => Promise<boolean> {
  const nicknames = (): readonly string[] => accountNicknames(store.getSettings())
  const onThisPc = { folder, crashedAt: watchForClosing(folder()) }
  return registerPoe2ReportHandlers(builds, nicknames, undefined, onThisPc).forget
}
