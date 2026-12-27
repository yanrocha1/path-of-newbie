import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { decideAccess } from '../access/decide'
import { readBuildFile } from '../build/pob-file'
import { PatientReader } from '../build/pob-file-stamp'
import { ownPlace, ownPlaceSync } from './own-place'

let root = ''
const at = (...names: string[]): string => path.join(root, ...names)
/** The name Windows itself gives a long one, as `MARIAD~1`; the same one where the disk gives none. */
const short = (place: string): string =>
  spawnSync('cmd', ['/d', '/c', `for %I in ("${place}") do @echo %~sI`], {
    encoding: 'utf8',
    windowsVerbatimArguments: true
  }).stdout.trim()

const HOME = 'Maria Aparecida da Silva'
beforeEach(() => {
  root = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'poe2-own-place-')))
  for (const folder of ['.ssh', 'Minhas Builds', 'dados do app/floating-workspace']) {
    mkdirSync(at(HOME, folder), { recursive: true })
  }
  writeFileSync(at(HOME, '.ssh', 'config'), 'made up')
  writeFileSync(at(HOME, 'Minhas Builds', 'Minha Lich.xml'), '<x/>')
  symlinkSync(at(HOME, 'Minhas Builds'), at(HOME, 'Atalho das builds'), 'junction')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const run = (
  command: string,
  home: string,
  cwd = path.join(home, 'dados do app/floating-workspace')
) =>
  decideAccess({
    mode: 'full-access',
    request: { kind: 'run', command },
    places: {
      homes: [at(HOME)],
      appData: path.join(home, 'dados do app'),
      cwd,
      env: { USERPROFILE: at(HOME) }
    },
    freeFolders: []
  }).does

it('is no place of its own behind a link', async () => {
  const [file, linked] = ['Minhas Builds', 'Atalho das builds'].map((folder) =>
    at(HOME, folder, 'Minha Lich.xml')
  ) as [string, string]
  expect([await ownPlace(file), ownPlaceSync(file)]).toEqual([file, file])
  expect([await ownPlace(linked), ownPlaceSync(linked)]).toEqual([null, null])
  expect(await ownPlace(at('nothing'))).toBeNull()
  await expect(readBuildFile(linked)).rejects.toThrow('somewhere else')
})

it('judges the same with the data of the app on another disk, and not a folder that became a link', () => {
  symlinkSync(at(HOME), at('outro'), 'junction')
  expect(run('cat notas.txt', at('outro'))).toBe('allow')
  expect(run('cat ../ai-access.json', at('outro'))).toBe('deny')
  symlinkSync(at(HOME, '.ssh'), at(HOME, 'dados do app', 'trocada'), 'junction')
  expect(run('cat ./config', at(HOME), at(HOME, 'dados do app', 'trocada'))).toBe('deny')
})

it.runIf(process.platform === 'win32')(
  'takes the short name Windows gives for the same place, and never a link by it',
  async ({ skip }) => {
    const home = short(at(HOME))
    // GitHub's own disk gives them: there, a test that did not run says nothing.
    skip(!process.env.CI && !home.includes('~'), 'this disk gives no short names')
    expect(home).toContain('~')
    const file = path.join(home, 'Minhas Builds', 'Minha Lich.xml')
    const reader = new PatientReader({ look: 5000, read: 5000 })
    expect(await ownPlace(file)).toBe(at(HOME, 'Minhas Builds', 'Minha Lich.xml'))
    expect(await reader.isElsewhere(file)).toBe(false)
    expect(await reader.read(file)).toBe('<x/>')

    const linked = path.join(short(at(HOME, 'Atalho das builds')), 'Minha Lich.xml')
    expect(await reader.isElsewhere(linked)).toBe(true)
    await expect(reader.read(linked)).rejects.toThrow('somewhere else')

    expect(run('codex.exe login', home)).toBe('ask')
    expect(run('Get-Content notas.txt', home)).toBe('allow')
    const closed = [
      `Get-Content ${home}\\.ssh\\config`,
      `Copy-Item -Recurse ${home} D:\\copia`,
      `tar -cf a.tar ${home}`,
      'Get-Content ..\\ai-access.json'
    ]
    expect(closed.filter((command) => run(command, home) !== 'deny')).toEqual([])
    expect(closed.filter((command) => run(command, at(HOME)) !== 'deny')).toEqual([])
  }
)
