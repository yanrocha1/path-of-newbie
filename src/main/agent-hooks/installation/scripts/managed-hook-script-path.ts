import { homedir } from 'node:os'
import { join } from 'node:path'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'

// poe2: keep any managed hook script path under our own HOME dotdir instead of ~/.orca.
export function getSharedManagedScriptPath(scriptFileName: string): string {
  return join(homedir(), POE2_APP_IDENTITY.homeDirName, 'agent-hooks', scriptFileName)
}
