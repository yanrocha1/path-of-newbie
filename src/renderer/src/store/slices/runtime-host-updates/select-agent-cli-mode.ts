import { isLeftOut } from '@/poe2/shell/left-out-calls' // poe2: never ask what main refuses
import type { AppState } from '../../types'
import {
  agentCliPolicy,
  effectiveAgentCliUpdateMode
} from '../../../../../shared/updater/agent-cli-update-mode'

export function selectAgentCliMode({ settings, orcaProfileAuthStatus }: AppState) {
  if (isLeftOut('agentCliUpdate.check')) {
    return 'off'
  }
  return effectiveAgentCliUpdateMode(settings, agentCliPolicy(orcaProfileAuthStatus))
}
