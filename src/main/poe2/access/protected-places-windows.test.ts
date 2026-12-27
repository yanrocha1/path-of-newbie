import type * as NodePath from 'node:path'
import { expect, it, vi } from 'vitest'
import { closedInCommand } from './protected-commands'
import { isAnotherPc, isProtectedPlace, namedPlace } from './protected-places'
import { decideAccess } from './decide'
import { onlyShows } from './reading-commands'
import { claudeRequest } from './requests'

vi.mock('node:path', async (original) => {
  const { win32 } = await original<typeof NodePath>()
  return { ...win32, default: win32 }
})

const places = {
  homes: ['C:\\Users\\Ana'],
  appData: 'C:\\Users\\Ana\\AppData\\Roaming\\path-of-newbie',
  cwd: 'C:\\Users\\Ana\\AppData\\Roaming\\path-of-newbie\\floating-workspace',
  env: { APPDATA: 'C:\\Users\\Ana\\AppData\\Roaming' }
}

it('knows the private places however Windows lets them be written', () => {
  const closed = [
    'c:/users/ana/.SSH/config',
    'C:\\Users\\Ana\\.ssh.\\config',
    'C:\\Users\\Ana\\.codex\\auth.json::$DATA',
    '\\\\?\\C:\\Users\\Ana\\.claude\\x',
    '\\\\localhost\\C$\\Users\\Ana\\.claude\\x',
    '%APPDATA%\\path-of-newbie\\x',
    '..\\ai-access.json',
    'C:\\Users\\Ana\\Documents\\..\\.aws\\config',
    'file:///C:/Users/Ana/.ssh/config',
    'file:///C:/Users/Ana/.s%73h/config',
    '\\??\\C:\\Users\\Ana\\.ssh\\config',
    '\\\\?\\UNC\\localhost\\C$\\Users\\Ana\\.ssh\\config',
    // A tool that takes the name as written goes up from it, whatever the variable holds.
    'C:\\Users\\Ana\\%APPDATA%\\..\\.ssh\\config',
    'C:\\Users\\Ana\\$HOME\\..\\.ssh\\config',
    'C:..\\..\\path-of-newbie\\ai-access.json',
    'C:\\Users\\Ana\\AppData\\Local\\Any Browser\\User Data\\Default\\x',
    'C:\\Users\\Ana\\AppData\\Roaming\\orca\\claude-profiles\\x',
    'E:\\Backup\\ConsoleHost_history.txt'
  ]
  expect(closed.filter((each) => !isProtectedPlace(each, places))).toEqual([])
  expect(isProtectedPlace('C:\\Users\\Ana\\Documents\\guia.txt', places)).toBe(false)
  expect(isProtectedPlace('D:\\Jogos\\filtro.filter', places)).toBe(false)
  expect(isAnotherPc(namedPlace('\\\\outro-pc\\c$\\x', places))).toBe(true)
  const commands = [
    'type %APPDATA%\\path-of-newbie\\ai-access.json',
    'gc "C:\\Users\\Ana\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\x"',
    'copy C:/Users/Ana/.ssh/config D:\\',
    'powershell -File:C:\\Users\\Ana\\.codex\\x',
    'python -c "open(r\'C:\\Users\\Ana\\AppData\\Roaming\\discord\\x\')"',
    'cat "C:/Users/Ana/AppData/Roaming/dis"cord/x',
    'cat C:/Users/Ana/AppData/Roaming/disc*/x',
    'cd $env:APPDATA; gc discord\\x',
    'wsl cat /mnt/c/Users/Ana/AppData/Roaming/discord/x',
    'gc C:\\guia.txt,C:\\Users\\Ana\\AppData\\Roaming\\discord\\x'
  ]
  expect(commands.filter((each) => !closedInCommand(each, places))).toEqual([])
  expect(closedInCommand('notepad C:\\Users\\Ana\\Documents\\guia.txt', places)).toBeNull()
})

const decide = (
  mode: Parameters<typeof decideAccess>[0]['mode'],
  request: Parameters<typeof decideAccess>[0]['request']
): string => decideAccess({ mode, request, places, freeFolders: [] }).does

it('asks before a file that would run later, however its name ends', () => {
  const edit = (file: string): string => decide('accept-edits', { kind: 'edit', paths: [file] })
  expect(edit('D:\\Jogos\\guia.txt')).toBe('allow')
  const runs = [
    'D:\\x.ps1.',
    'D:\\x.ps1::$DATA',
    'D:\\pob\\main.lua',
    'D:\\.gitconfig',
    'D:\\projeto\\.vscode\\tasks.json',
    'C:\\Windows.\\x.txt',
    'C:\\Users\\Ana\\AppData\\Local\\Programs\\x\\y.txt'
  ]
  expect(runs.filter((file) => edit(file) !== 'ask')).toEqual([])
})

it('keeps the folder of a search that also has a pattern of names', () => {
  const closed = 'C:\\Users\\Ana\\.ssh'
  expect(decide('full-access', claudeRequest('Grep', { path: closed, glob: '/id' }, 'D:\\'))).toBe(
    'deny'
  )
})

it('follows a name from the folder the AI is in', () => {
  const read = { file_path: '..\\.ssh\\config' }
  expect(decide('full-access', claudeRequest('Read', read, 'C:\\Users\\Ana\\Desktop'))).toBe('deny')
})

it('refuses a command whose words are hidden or too many to read', () => {
  const run = (command: string): string => decide('full-access', { kind: 'run', command })
  expect(run('powershell -enc ZQBjAGgAbwA=')).toBe('deny')
  expect(run(`echo ${'a'.repeat(50_000)}`)).toBe('deny')
  expect(run('powershell -ExecutionPolicy Bypass -File D:\\x.ps1')).toBe('allow')
})

it('lets pass unasked only a command that is plain to its end', () => {
  const plain = ['Get-Content D:\\guia.txt -Tail 5', 'ls "D:/Jogos"', 'gc $env:APPDATA\\x.txt']
  expect(plain.filter((command) => !onlyShows(command))).toEqual([])
  const doubtful = [
    'gc C:\\Users\\Ana\\$env:NONE.ssh\\config',
    'cat C:/Users/Ana/$home.ssh/config',
    'cat D:/x/.e"nv"',
    'gc a,\\\\other\\x',
    'gc -Path:\\\\other\\x',
    'grep -d recurse x D:/x',
    'grep --recu x D:/x',
    'grep -f D:/list.txt x',
    'wc --files0-from=D:/list.txt',
    'findstr /f:D:\\list.txt x',
    'gci HKCU:\\Software',
    'gc C:x.txt'
  ]
  expect(doubtful.filter(onlyShows)).toEqual([])
})
