import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readPlace } from '../../../shared/poe2/windows/question'

let folder = ''
vi.mock('../../../shared/app-lifecycle/app-environment', () => ({
  getAppEnvironment: () => ({ getPath: () => folder })
}))

/** As when the app opens again. */
const openApp = async () => {
  vi.resetModules()
  return (await import('./person-mark')).personMark
}

const ANA = { id: 'account-1', email: 'ana@example.com', place: null }

beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'poe2-mark-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

it('stays when the same person signs in again, also after the app was closed', async () => {
  const mark = await (await openApp())('claude', ANA)
  const again = { ...ANA, id: 'account-2', email: ' Ana@Example.com ' }
  expect(await (await openApp())('claude', again)).toBe(mark)
})

it('is another for another person, another AI and another company of the same email', async () => {
  const personMark = await openApp()
  const marks = await Promise.all([
    personMark('claude', ANA),
    personMark('chatgpt', ANA),
    personMark('claude', { ...ANA, email: 'bia@example.com' }),
    personMark('claude', { ...ANA, place: 'company' })
  ])
  expect(new Set(marks).size).toBe(4)
})

it('never makes one of two accounts whose email was not told', async () => {
  const personMark = await openApp()
  const one = await personMark('claude', { ...ANA, email: null })
  expect(await personMark('claude', { ...ANA, id: 'account-2', email: ' ' })).not.toBe(one)
})

it('says nobody, keeps nobody, and cannot be guessed from the email on another PC', async () => {
  const mark = await (await openApp())('claude', ANA)
  expect(readPlace({ chat: 'chat-one', ai: 'claude', account: mark })?.account).toBe(mark)
  expect(mark).not.toMatch(/ana|example/i)
  const [file, ...others] = readdirSync(folder)
  expect(others).toEqual([])
  expect(readFileSync(join(folder, file!), 'utf8')).toMatch(/^[0-9a-f]{64}$/)
  rmSync(join(folder, file!))
  expect(await (await openApp())('claude', ANA)).not.toBe(mark)
})

it('starts over from a damaged file', async () => {
  writeFileSync(join(folder, 'poe2-person-mark.key'), 'half')
  const mark = await (await openApp())('claude', ANA)
  expect(await (await openApp())('claude', ANA)).toBe(mark)
})
