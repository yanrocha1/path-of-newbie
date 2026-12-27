import { POE2_APP_IDENTITY } from './app-identity'

/** Whether this version has the AI. One taken out of a version keeps its conversations on the disk. */
export function isAiHere(agent: string): boolean {
  switch (agent) {
    case 'antigravity':
      return POE2_APP_IDENTITY.geminiByAntigravity
    case 'opencode2':
      return POE2_APP_IDENTITY.apiKeys
    default:
      return true
  }
}
