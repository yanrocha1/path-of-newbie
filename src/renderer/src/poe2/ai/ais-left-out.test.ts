import { expect, it, vi } from 'vitest'
import identityJson from '../../../../shared/poe2/app-identity.json'

vi.mock('../../../../shared/poe2/app-identity', () => ({
  POE2_APP_IDENTITY: { ...identityJson, geminiByAntigravity: false, apiKeys: false }
}))

it('leaves the AIs out of the version and keeps what is saved of them', async () => {
  const { AIS } = await import('./ai-registry')
  const { savedChatBuilds } = await import('../chat/chat-builds')
  const { savedAiOptions } = await import('../preferences/saved-texts')
  expect(AIS.map(({ id }) => id)).toEqual(['opencode', 'chatgpt', 'claude'])
  const main = { gemini: 'chat-1', claude: 'chat-2', key: 'chat-3' }
  expect(savedChatBuilds({ builds: { one: { main } } }).builds.one?.main).toEqual(main)
  const options = { gemini: { model: 'gemini-3-pro' }, key: { model: 'deepseek/x' } }
  expect(savedAiOptions(options)).toEqual(options)
})
