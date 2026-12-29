import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { POE2_ALLOWED_PRELOAD_API } from './preload-allowlist'

const SCREENS = path.resolve(import.meta.dirname, '../../renderer/src/poe2')
/** The screen looks first whether these are there. */
const MAY_LACK = new Set(['poe2Engine.gemGains', 'poe2Engine.stopGemGains'])

// The types know every name, so only the installed app would find one missing: it would not open.
it('lets through every name the screens call', () => {
  const missing = globSync('**/*.{ts,tsx}', { cwd: SCREENS })
    .filter((file) => !/\.(test|fixture|test-support)\./.test(file))
    .flatMap((file) => [
      ...readFileSync(path.join(SCREENS, file), 'utf8').matchAll(
        /window\s*\.api\s*\.(\w+)\s*\.(\w+)/g
      )
    ])
    .filter(([, space, name]) => !POE2_ALLOWED_PRELOAD_API[space]?.includes(name))
    .map(([, space, name]) => `${space}.${name}`)
    .filter((name) => !MAY_LACK.has(name))
  expect(missing).toEqual([])
})
