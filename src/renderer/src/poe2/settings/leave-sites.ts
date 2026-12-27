import { closeAllTabs } from '../browser/browser-store'

/** Logs out of every site of the Browser tab. False when something may still be kept. */
export async function leaveSites(): Promise<boolean> {
  // An open page would keep its login, so the pages go first.
  closeAllTabs()
  try {
    return await window.api.poe2Web.forgetSites()
  } catch (error) {
    console.error('[poe2] the sites were not forgotten', error)
    return false
  }
}
