import { registerPoe2Version } from './app-version/version-ipc'
import { registerPoe2Count } from './count/count-ipc'

/** What this copy of the app asks and tells of itself: whether there is a later one, and that it is open. */
export function registerPoe2ThisCopy(folder: () => string): void {
  registerPoe2Version(folder)
  registerPoe2Count(folder)
}
