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
  const workspace = join(appData, 'floating-workspace')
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

it('is not misled by quotes, nor by going to the folder first', () => {
  const appData = join(home, 'app')
  const workspace = join(appData, 'floating-workspace')
  const from = (cwd: string, command: string): string | null =>
    closedInCommand(command, { homes: [home], appData, cwd, workspace, env: {} })
  const at = inBash(base)
  const quoted = [
    `echo "cd " ; cat ${at}/link/config "x"`,
    `echo 'cd ' && cat ${at}/link/config 'x'`,
    `echo "cd " ; cd ${at} ; cat "./link/config"`,
    `cat "cd "/a ${at}/link/config" y"`,
    `git -C "x cd " status ; cd ${at} && cat "./link/config"`
  ]
  expect(quoted.filter((command) => from(workspace, command) === null)).toEqual([])
  const first = [
    'cd link && cat config',
    'cd app && cat accounts',
    'git -C link show x',
    'tar -cf a.tar -C link config'
  ]
  expect(first.filter((command) => from(home, command) === null)).toEqual([])
  const everyday = [
    `cd '${inBash(home)}/free' && cat x`,
    `cd "${inBash(home)}" ; ls free`,
    'git commit -m "cd to the folder; then build"',
    `cd "${inBash(workspace)}" && cat notes.txt`,
    'cd "D:/Program Files (x86)/Game" && ls'
  ]
  expect(everyday.filter((command) => from(workspace, command) !== null)).toEqual([])
  const app = `cd "${inBash(workspace)}" &&`
  const fromHome = everyday.filter((command) => !command.startsWith(app))
  expect(fromHome.filter((command) => from(home, command) !== null)).toEqual([])
  const up = [`${app} cat ../accounts.json`, `${app} cat ../../link/x`, `${app} cd .. && ls`]
  expect(up.filter((command) => from(home, command) === null)).toEqual([])
})

it('does not stop the app over a command with many folders', () => {
  const many = (one: (at: number) => string): string =>
    `echo ${Array.from({ length: 800 }, (_, at) => one(at)).join(' ')}`
  const began = performance.now()
  expect(closed(many((at) => `"cd d${at}"`))).not.toBeNull()
  expect(closed(many(() => '"cd x"'))).not.toBeNull()
  expect(closed(many((at) => `; cd x; ls ./y${at}`))).not.toBeNull()
  expect(performance.now() - began).toBeLessThan(20_000)
  const pulls = Array.from({ length: 7 }, (_, at) => `git -C p${at} pull`).join('; ')
  expect(closed(pulls)).toBeNull()
  expect(closed('echo "cd a" "cd b" "cd c" "cd d"')).toBeNull()
}, 30_000)

it('leaves a free folder free in the same ways', () => {
  expect(ways(join(home, 'free', 'x')).filter((command) => closed(command) !== null)).toEqual([])
})
