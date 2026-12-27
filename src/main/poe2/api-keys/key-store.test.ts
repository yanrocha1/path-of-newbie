import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { savedFiles } from '../saved-data/saved-files'
import { API_KEYS_FILE, ApiKeyStore } from './key-store'
import { PRETEND_KEYS, PRETEND_LOCK } from './pretend-keys.test-support'

let folder: string
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'poe2-chaves-'))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const open = (canLock = true): ApiKeyStore => new ApiKeyStore(folder, PRETEND_LOCK, () => canLock)

it('keeps a key only locked, shows four letters of it, and opens it after a restart', () => {
  expect(open().save('deepseek', `  ${PRETEND_KEYS.deepseek}\n`)).toEqual({ ok: true })
  const written = readFileSync(path.join(folder, API_KEYS_FILE), 'utf8')
  expect(written).not.toContain('inventada')
  expect(written).not.toContain('aaaa')
  const again = open()
  expect(again.key('deepseek')).toBe(PRETEND_KEYS.deepseek)
  expect(JSON.stringify(again.state())).toBe(
    '{"keys":[{"provider":"deepseek","lastFour":"aaaa"}],"active":"deepseek","canKeep":true}'
  )
})

it('keeps nothing where the system cannot lock it, or where the lock hides nothing', () => {
  expect(open(false).save('google', PRETEND_KEYS.google)).toEqual({
    ok: false,
    reason: 'cannotLock'
  })
  const plain = new ApiKeyStore(
    folder,
    { encryptString: (text) => Buffer.from(text), decryptString: (locked) => locked.toString() },
    () => true
  )
  expect(plain.save('google', PRETEND_KEYS.google)).toEqual({ ok: false, reason: 'cannotLock' })
  expect(readdirSync(folder)).toEqual([])
})

it('refuses what is no key, and erases for good', () => {
  const store = open()
  expect(store.save('google', 'minha chave aqui')).toEqual({ ok: false, reason: 'notAKey' })
  store.save('google', PRETEND_KEYS.google)
  store.save('openrouter', PRETEND_KEYS.openrouter)
  store.erase('openrouter')
  expect(store.state().active).toBe('google')
  store.erase('google')
  expect(store.key('google')).toBeNull()
  expect(readdirSync(folder)).toEqual([])
})

it('stays out of the copies the app makes of the data', async () => {
  open().save('deepseek', PRETEND_KEYS.deepseek)
  expect(JSON.stringify(await savedFiles(folder))).not.toContain('api-keys')
})
