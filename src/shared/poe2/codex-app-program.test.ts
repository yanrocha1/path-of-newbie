import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { getWindowsPackageManagerBinDirectories } from '../shell/command-resolution/windows-append-only-seed-dirs'
import { codexAppProgramDirectories } from './codex-app-program'

it("finds the official ChatGPT app's program, newest first", () => {
  const home = mkdtempSync(join(tmpdir(), 'poe2-codex-app-'))
  expect(codexAppProgramDirectories(home)).toEqual([])
  const root = join(home, 'AppData', 'Local', 'OpenAI', 'Codex', 'bin')
  for (const [name, file, day] of [
    ['old', 'codex.exe', 1],
    ['new', 'codex.exe', 2],
    ['other', 'rg.exe', 3]
  ] as const) {
    mkdirSync(join(root, name), { recursive: true })
    writeFileSync(join(root, name, file), '')
    utimesSync(join(root, name, file), day * 86_400, day * 86_400)
  }
  expect(codexAppProgramDirectories(home)).toEqual([join(root, 'new'), join(root, 'old')])
  expect(getWindowsPackageManagerBinDirectories(home)).toContain(join(root, 'new'))
})
