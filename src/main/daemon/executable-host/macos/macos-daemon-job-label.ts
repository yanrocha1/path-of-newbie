import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { PROTOCOL_VERSION } from '../../protocol/daemon-protocol-version'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'

/** Keep labels stable across upgrades, isolated by profile, protocol, and optional role suffix. */
export function macDaemonJobLabel(
  userDataPath: string,
  protocolVersion = PROTOCOL_VERSION,
  labelSuffix?: string
): string {
  const profileKey = createHash('sha256').update(resolve(userDataPath)).digest('hex').slice(0, 16)
  const suffix = labelSuffix ? `.${labelSuffix}` : ''
  // poe2: use our own appId prefix for daemon job labels.
  return `${POE2_APP_IDENTITY.appId}.terminal.${profileKey}.v${protocolVersion}${suffix}`
}
