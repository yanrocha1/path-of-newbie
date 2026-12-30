import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { on: () => undefined }, powerMonitor: { on: () => undefined } }))
import { OPEN_MARK_FILE, openMark } from './closed-by-itself'

const HOUR = 3_600_000
const NOW = Date.parse('2026-12-28T12:00:00Z')
let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-mark-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('knows the last time ended by itself, once for each time', () => {
  const pcSince = NOW - 9 * HOUR
  expect(openMark(folder, NOW, pcSince).crashedAt).toBeNull()
  // It closed by itself: nothing cleared the mark.
  const second = openMark(folder, NOW + HOUR, pcSince)
  expect(second.crashedAt).toBe(NOW)
  second.clear()
  expect(openMark(folder, NOW + 2 * HOUR, pcSince).crashedAt).toBeNull()
})

it('blames nobody for a PC that was turned off, nor for a mark it cannot read', async () => {
  openMark(folder, NOW, NOW - HOUR)
  expect(openMark(folder, NOW + 5 * HOUR, NOW + 4 * HOUR).crashedAt).toBeNull()
  for (const broken of ['', '{"at":"x"}', 'null', '{"at":1e999}']) {
    await writeFile(path.join(folder, OPEN_MARK_FILE), broken)
    expect(openMark(folder, NOW, 0).crashedAt).toBeNull()
  }
  expect(await readdir(folder)).toEqual([OPEN_MARK_FILE])
})
