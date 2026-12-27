// Shared profile state root: standard setups share `~/.orca`, isolated profiles stay under `<userData>`.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import { POE2_APP_IDENTITY } from '../../shared/poe2/app-identity'

export type ProfileStatePaths = {
  userData: string
  appData: string
  home: string
  xdgDataHome?: string
}

function defaultAppDataPath(home: string): string {
  if (process.platform === 'darwin') {
    return join(home, 'Library', 'Application Support')
  }
  if (process.platform === 'win32') {
    return process.env.APPDATA || join(home, 'AppData', 'Roaming')
  }
  return process.env.XDG_CONFIG_HOME || join(home, '.config')
}

function resolveProfileStatePaths(userDataPath?: string): ProfileStatePaths {
  const home = homedir()
  const hasEnv = hasAppEnvironment()
  // poe2: never fall back to ~/.orca outside our own userData.
  const userData =
    userDataPath ??
    (hasEnv ? getCanonicalUserDataPath() : join(home, POE2_APP_IDENTITY.homeDirName))
  const appData = hasEnv ? getAppEnvironment().getPath('appData') : defaultAppDataPath(home)
  return {
    userData,
    appData,
    home,
    xdgDataHome: process.env.XDG_DATA_HOME || undefined
  }
}

/** `~/.orca` for every profile a real setup runs on (desktop, shared dev, orcad's defaults,
 *  shared-home servers), `<userData>` for any other data folder so isolated runs stay self-contained. */
export function profileStateRoot(paths: ProfileStatePaths = resolveProfileStatePaths()): string {
  // poe2: always keep profile state inside our own userData instead of ~/.orca.
  return paths.userData
}

/** Connector state folder: `~/.orca/<connector>` on standard profiles, `<userData>/<connector>` otherwise. */
export function connectorStateFolder(
  connector: string,
  userDataPath?: string,
  paths?: Omit<ProfileStatePaths, 'userData'>
): string {
  const resolved = paths
    ? { ...paths, userData: userDataPath ?? join(paths.home, POE2_APP_IDENTITY.homeDirName) }
    : resolveProfileStatePaths(userDataPath)
  return join(profileStateRoot(resolved), connector)
}
