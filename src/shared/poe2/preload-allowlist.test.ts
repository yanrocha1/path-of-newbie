import { globSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { POE2_ALLOWED_PRELOAD_API } from './preload-allowlist'

const SCREENS = path.resolve(import.meta.dirname, '../../renderer/src/poe2')
/** The screen looks first whether these are there. */
const MAY_LACK = new Set(['poe2Engine.gemGains', 'poe2Engine.stopGemGains'])

/** Called on the spot, taken out of `window.api` first, or handed to a function that names it `api`. */
function callsIn(text: string): readonly (readonly [space: string, name: string])[] {
  const handed = [...text.matchAll(/window\s*\.api\s*\.(\w+)\b(?!\s*\??\.)/g)].map(
    ([, one]) => one!
  )
  const named = [...text.matchAll(/\bapi\.(\w+)\(/g)].map(([, name]) => name!)
  return [
    ...[...text.matchAll(/window\s*\.api\s*\.(\w+)\s*\??\.(\w+)/g)].map(
      (one) => [one[1]!, one[2]!] as const
    ),
    ...[...text.matchAll(/(?<![.\w])(poe2\w+)\s*\.(\w+)\(/g)].map(
      (one) => [one[1]!, one[2]!] as const
    ),
    ...[...new Set(handed)].flatMap((space) => named.map((name) => [space, name] as const))
  ]
}

// The types know every name, so only the installed app would find one missing: it would not open.
it('lets through every name the screens call', () => {
  const missing = globSync('**/*.{ts,tsx}', { cwd: SCREENS })
    .filter((file) => !/\.(test|fixture|test-support)\./.test(file))
    .flatMap((file) => callsIn(readFileSync(path.join(SCREENS, file), 'utf8')))
    .filter(([space, name]) => !POE2_ALLOWED_PRELOAD_API[space]?.includes(name))
    .map(([space, name]) => `${space}.${name}`)
    .filter((name) => !MAY_LACK.has(name))
  expect(missing).toEqual([])
})
