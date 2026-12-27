import { expect, it, vi } from 'vitest'
import identityJson from '../../../shared/poe2/app-identity.json'

vi.mock('../../../shared/poe2/app-identity', () => ({
  POE2_APP_IDENTITY: { ...identityJson, geminiByAntigravity: false, apiKeys: false }
}))

it('never opens the AIs this version leaves out', async () => {
  const { POE2_ALLOWED_AI_AGENTS } = await import('./allowed-agents')
  expect([...POE2_ALLOWED_AI_AGENTS]).toEqual(['claude', 'codex', 'opencode'])
})
