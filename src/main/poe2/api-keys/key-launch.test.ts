import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { cutAiChildEnv } from '@orca/process-host/ai-child-env'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { opencodeHelperConfig } from '../ai/opencode'
import { KEY_AGENT } from './key-agent'
import { keyedLaunchEnv } from './key-launch'
import { forgetPretendKeys, keyChat, PRETEND_KEYS, pretendKeys } from './pretend-keys.test-support'

let folder: string
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'poe2-chaves-'))
})
afterEach(() => {
  forgetPretendKeys()
  rmSync(folder, { recursive: true, force: true })
})

/** Keys the person keeps in their own Windows. */
const OF_THE_PC = {
  DEEPSEEK_API_KEY: 'do-windows-1',
  OPENROUTER_API_KEY: 'do-windows-2',
  GOOGLE_GENERATIVE_AI_API_KEY: 'do-windows-3',
  OPENAI_API_KEY: 'do-windows-4'
}

it.each([
  ['deepseek/x', 'DEEPSEEK_API_KEY', 'deepseek', 'https://api.deepseek.com'],
  ['openrouter/deepseek/x', 'OPENROUTER_API_KEY', 'openrouter', 'https://openrouter.ai/api/v1'],
  [
    'google/x',
    'GOOGLE_GENERATIVE_AI_API_KEY',
    'google',
    'https://generativelanguage.googleapis.com/v1beta'
  ]
] as const)('gives %s only its own key, by name in the settings', (model, name, id, address) => {
  pretendKeys(folder, ['deepseek', 'openrouter', 'google'], keyChat(model))
  const env = cutAiChildEnv('opencode', { ...OF_THE_PC, ...keyedLaunchEnv(KEY_AGENT, 'c') })
  const settings = env.OPENCODE_CONFIG_CONTENT ?? ''
  expect(Object.keys(env).filter((key) => key.endsWith('API_KEY'))).toEqual([name])
  expect(env[name]).toBe(PRETEND_KEYS[id])
  expect(settings).not.toContain(PRETEND_KEYS[id])
  expect(JSON.parse(settings)).toMatchObject({
    enabled_providers: [id],
    model,
    providers: { [id]: { settings: { apiKey: `{env:${name}}`, baseURL: address } } }
  })
})

it('does nothing by itself on a model the person did not pick', () => {
  pretendKeys(folder, ['openrouter'], keyChat('openrouter/deepseek/x'))
  const { agents } = JSON.parse(keyedLaunchEnv(KEY_AGENT, 'c')?.OPENCODE_CONFIG_CONTENT ?? '')
  expect(agents.title).toEqual({ disabled: true })
  expect(agents.compaction).toEqual({ model: 'openrouter/deepseek/x' })
  expect(agents.summary).toEqual({ model: 'openrouter/deepseek/x' })
})

it('never opens two programs with one state folder', () => {
  pretendKeys(folder, ['deepseek'], keyChat('deepseek/x'))
  const places = [
    keyedLaunchEnv(KEY_AGENT, 'c'),
    keyedLaunchEnv(KEY_AGENT, 'c'),
    keyedLaunchEnv(KEY_AGENT)
  ].map((env) => cutAiChildEnv('opencode', env ?? {}).XDG_STATE_HOME)
  expect(new Set(places).size).toBe(3)
  expect(places.every((place) => place?.startsWith(folder))).toBe(true)
})

it('lets no key reach another AI, nor the free one', () => {
  pretendKeys(folder, ['deepseek'], keyChat('deepseek/x'))
  const keyed = { ...OF_THE_PC, ...keyedLaunchEnv(KEY_AGENT, 'c') }
  for (const ai of ['claude', 'codex'] as const) {
    expect(JSON.stringify(cutAiChildEnv(ai, keyed))).not.toMatch(/sk-inventada|do-windows/)
  }
  const free = cutAiChildEnv('opencode', {
    ...keyed,
    OPENCODE_CONFIG_CONTENT: opencodeHelperConfig({ v2: true })
  })
  expect(JSON.stringify(free)).not.toMatch(/sk-inventada|do-windows/)
  expect(keyedLaunchEnv('opencode', 'c')).toBeUndefined()
})

it('opens nothing without a chosen model or without its key', () => {
  pretendKeys(folder, ['deepseek'], { provider: KEY_AGENT })
  expect(() => keyedLaunchEnv(KEY_AGENT, 'c')).toThrow(/no model/i)
  pretendKeys(folder, ['deepseek'], keyChat('opencode/qualquer'))
  expect(() => keyedLaunchEnv(KEY_AGENT, 'c')).toThrow(/no model/i)
  pretendKeys(folder, ['deepseek'], keyChat('google/x'))
  expect(() => keyedLaunchEnv(KEY_AGENT, 'c')).toThrow(/not signed in/i)
})
