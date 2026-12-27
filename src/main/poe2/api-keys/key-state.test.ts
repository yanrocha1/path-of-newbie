import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { closeEveryKeyState, closeKeyState, KEY_STATE_FOLDER } from './key-state'

let folder: string
let other: ChildProcess
beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'poe2-estado-'))
  other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
})
afterEach(() => {
  other.kill('SIGKILL')
  rmSync(folder, { recursive: true, force: true })
})

function leftover(root: string): string {
  const state = path.join(folder, root, 'deepseek-antiga')
  mkdirSync(path.join(state, 'opencode'), { recursive: true })
  writeFileSync(path.join(state, 'opencode', 'service.json'), JSON.stringify({ pid: other.pid }))
  return state
}

it('takes a leftover away and leaves alone whoever has its number now', async () => {
  const state = leftover(KEY_STATE_FOLDER)
  await closeEveryKeyState(folder)
  expect(existsSync(state)).toBe(false)
  expect(other.exitCode ?? other.signalCode).toBeNull()
})

it('removes no folder that is not one of its own', async () => {
  const state = leftover('outra')
  await closeKeyState(state)
  await closeKeyState(undefined)
  expect(existsSync(state)).toBe(true)
})
