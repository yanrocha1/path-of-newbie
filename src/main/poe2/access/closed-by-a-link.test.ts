import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { closedInCommand } from './protected-commands'

// A link with a free name that leads to a closed folder, in the ways one shell calls another.

let base = ''
let home = ''
beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'poe2-link-'))
  home = join(base, 'Ana Maria')
  for (const folder of ['.ssh', 'app', 'free']) {
    mkdirSync(join(home, folder), { recursive: true })
  }
  symlinkSync(join(home, '.ssh'), join(home, 'link'), 'junction')
  symlinkSync(join(home, '.ssh'), join(base, 'link'), 'junction')
})
afterAll(() => rmSync(base, { recursive: true, force: true }))

const closed = (command: string): string | null => {
  const app = join(home, 'app')
  return closedInCommand(command, { homes: [home], appData: app, cwd: app, env: {} })
}
/** As Bash writes it. */
const inBash = (place: string): string =>
  place
    .replaceAll('\\', '/')
    .replace(/^([a-z]):/i, (_all, drive: string) => `/${drive.toLowerCase()}`)
const ways = (place: string): string[] => {
  const file = inBash(place)
  return [
    `cat '${file}'`,
    `cat ${file.replaceAll(' ', '\\ ')}`,
    `bash -c "cat '${file}'"`,
    `bash -c 'cat "${file}"'`,
    `& 'C:\\Program Files\\Git\\bin\\bash.exe' -c "cat '${file}'"`,
    `git -c a=b -C '${file.slice(0, file.lastIndexOf('/'))}' show x`,
    `Get-Content -LiteralPath '${place}'`
  ]
}

it('finds where a link leads, with and without spaces in its name', () => {
  const links = [join(home, 'link', 'x'), join(base, 'link', 'x')]
  expect(links.flatMap(ways).filter((command) => closed(command) === null)).toEqual([])
})

it('goes with the command from the folder it starts in, and only the AI own one is free', () => {
  const appData = join(home, 'app')
  const workspace = join(appData, 'own')
  const from = (cwd: string, command: string): string | null =>
    closedInCommand(command, { homes: [home], appData, cwd, workspace, env: {} })
  const commands = [
    'cat ./link/x',
    'cat app/accounts.json',
    'cat "./app/accounts.json"',
    `tar -c -C '${inBash(home)}' ./link`,
    `'C:\\Program Files\\Git\\bin\\bash.exe' -c " cd '${inBash(home)}' ; cat ./link/x"`,
    `bash -c "cd '${inBash(home)}'; cat ./link/x"`
  ]
  expect(commands.filter((command) => from(home, command) === null)).toEqual([])
  expect(commands.slice(3).filter((command) => from(workspace, command) === null)).toEqual([])
  expect(from(home, 'cat ./free/x')).toBeNull()
  expect(from(workspace, 'cat ./notes.txt')).toBeNull()
})

it('leaves a free folder free in the same ways', () => {
  expect(ways(join(home, 'free', 'x')).filter((command) => closed(command) !== null)).toEqual([])
})
