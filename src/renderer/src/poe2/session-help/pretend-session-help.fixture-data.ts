import type { PreloadApi } from '../../../../preload/api-types'
import { NO_SESSION_HELP } from '../../../../shared/poe2/session-help'

const same = async (): Promise<typeof NO_SESSION_HELP> => NO_SESSION_HELP

/** The help of the session with nothing turned on. */
export const pretendSessionHelp: PreloadApi['poe2SessionHelp'] = {
  get: same,
  look: same,
  setFilter: async (on) => ({
    ...NO_SESSION_HELP,
    filter: { ...NO_SESSION_HELP.filter, on, isWorking: on }
  }),
  setBase: same,
  clean: same,
  neverSink: same,
  setVendors: async (on) => ({ ...NO_SESSION_HELP, vendors: { on, reminder: null } }),
  seen: same,
  onChanged: () => () => {}
}
