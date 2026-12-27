import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { parsePreferences } from '../preferences/saved-preferences'

const EXAMPLES = path.resolve('src/main/poe2/saved-data/examples')
const savedBy = (version: string): string =>
  readFileSync(path.join(EXAMPLES, version, 'floating-workspace', 'app-preferences.json'), 'utf8')

it.each(readdirSync(EXAMPLES))('does not send who used %s to the first run again', (version) => {
  const saved = JSON.parse(savedBy(version))
  const read = parsePreferences(savedBy(version))
  expect(read).toMatchObject({
    setupDone: true,
    asksName: saved.asksName ?? false,
    aiLater: false
  })
  expect(read.nickname).toBe(saved.nickname)
  expect(read.character).toBe(saved.character)
  expect(Object.keys(read.chats)).toEqual(Object.keys(saved.chats))
})
