// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const SCRIPT = readFileSync(path.resolve(__dirname, '../../../public/poe2-start-report.js'), 'utf8')
const original = console.error

beforeEach(() => {
  console.error = vi.fn()
  new Function(SCRIPT)()
})
afterEach(() => {
  console.error = original
})

const kept = (): readonly string[] => window.poe2StartReport?.errors ?? []

it('keeps failures and not other notices, which may repeat what the person wrote', () => {
  console.error('the person wrote this', { text: 'and this' })
  console.error('[poe2] not saved', new Error('disk full'), { text: 'and this' })
  expect(kept()).toHaveLength(1)
  expect(kept()[0]).toContain('[poe2] not saved')
  expect(kept()[0]).toContain('disk full')
  expect(kept()[0]).not.toContain('and this')
})

it('never cuts an e-mail in half, which would hide it from what removes e-mails', () => {
  console.error(`[poe2] ${'a '.repeat(1990)}somebody@example.com`)
  expect(kept()[0]).not.toContain('somebody')
})

it('keeps the last ones, each once', () => {
  for (let count = 0; count < 50; count++) {
    console.error(`[poe2] failure ${count}`)
    console.error(`[poe2] failure ${count}`)
  }
  expect(kept()).toHaveLength(20)
  expect(kept().at(-1)).toBe('[poe2] failure 49')
})
