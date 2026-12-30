import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import type { AgentFaceId } from '../../../../shared/poe2/player'
import { usePoe2Preferences } from '../preferences/preferences-store'

/** The one agent of this app, as the player set it up. Read here wherever it shows, so a change shows at once. */
export function useAgent(): { name: string; face: AgentFaceId } {
  const name = usePoe2Preferences((state) => state.agentName).trim()
  const face = usePoe2Preferences((state) => state.agentFace)
  return { name: name || POE2_APP_IDENTITY.displayName, face }
}
