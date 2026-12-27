import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { ReattachedPaintLedger } from './reattached-paint-ledger'

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'paint-ledger-'))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

it('writes nothing for no terminals, and still clears those of an earlier quit', async () => {
  const path = join(folder, 'ledger.json')
  await new ReattachedPaintLedger(path).save(new Map(), new Set())
  expect(existsSync(path)).toBe(false)
  const entry = { incarnationId: 'a', sequence: 1 }
  await new ReattachedPaintLedger(path).save(new Map([['pty', entry]]), new Set(['pty']))
  expect(readFileSync(path, 'utf-8')).toContain('pty')
  await new ReattachedPaintLedger(path).save(new Map(), new Set(['pty']))
  expect(readFileSync(path, 'utf-8')).not.toContain('pty')
})
