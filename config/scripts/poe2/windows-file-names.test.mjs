import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { namesWindowsRefuses } from './windows-file-names.mjs'

it('keeps no file Windows cannot check out', () => {
  const listed = execFileSync('git', ['ls-files', '-z'], {
    cwd: resolve(import.meta.dirname, '../../..'),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  })
  const paths = listed.split('\0').filter(Boolean)
  expect(paths).toContain('package.json')
  expect(namesWindowsRefuses(paths)).toEqual([])
})

it.each([
  'C:\\Users\\tester/.gemini/antigravity-cli/installation_id',
  ...[...'\\:*?"<>|'].map((sign) => `a/b${sign}c.txt`),
  'a/line\nbreak',
  'a/end.',
  'folder /file',
  'CON',
  'a/nul.txt',
  'com1/file'
])('refuses %j', (path) => {
  expect(namesWindowsRefuses([path])).toHaveLength(1)
})

it('refuses two names that differ only in case, files or folders', () => {
  expect(namesWindowsRefuses(['a/Read.md', 'a/read.md'])).toHaveLength(1)
  expect(namesWindowsRefuses(['Docs/a', 'docs/b'])).toHaveLength(1)
})

it('takes common names', () => {
  expect(namesWindowsRefuses(['.gitignore', 'a/console.ts', 'a/b c.tar.gz', 'a/ação.md'])).toEqual(
    []
  )
})
