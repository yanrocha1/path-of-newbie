import { initDaemonPtyProvider } from '../../daemon/providers/lifecycle/daemon-provider-init'

/** Orca keeps terminals and AIs running in a background program so they survive a restart. This app
 *  promises the opposite: closing it ends every AI it opened, so that program is never started. */
export const AI_OUTLIVES_APP: boolean = false

export const startBackgroundProgram: typeof initDaemonPtyProvider = async (...policy) => {
  if (AI_OUTLIVES_APP) {
    await initDaemonPtyProvider(...policy)
  }
}
