import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { findGameLog, gameLogIn, windowsGamePlaces } from './find-game-log'

vi.mock('node:fs/promises', async (load) => {
  const real = await load<{ stat: typeof stat }>()
  return { ...real, stat: vi.fn(real.stat) }
})

let root: string
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-find-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

async function game(...place: string[]): Promise<string> {
  const log = path.join(root, ...place, 'Path of Exile 2', 'logs', 'Client.txt')
  await mkdir(path.dirname(log), { recursive: true })
  await writeFile(log, '')
  return log
}
const nowhere = { steamFolders: [], gameFolders: [], usualFolders: [] }

it('finds the game in any library Steam lists', async () => {
  const log = await game('other disk', 'steamapps', 'common')
  const steam = path.join(root, 'Steam')
  await mkdir(path.join(steam, 'steamapps'), { recursive: true })
  const library = path.join(root, 'other disk').replaceAll('\\', '\\\\')
  await writeFile(
    path.join(steam, 'steamapps', 'libraryfolders.vdf'),
    `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${library}"\n\t}\n}\n`
  )
  expect(await findGameLog({ ...nowhere, steamFolders: [steam] })).toBe(log)
})

it('takes the one played last, wherever it is', async () => {
  const [old, last, usual] = [await game('a'), await game('b'), await game('c')]
  await utimes(old, new Date(2020, 1), new Date(2020, 1))
  await utimes(usual, new Date(2021, 1), new Date(2021, 1))
  const folderOf = (log: string): string => path.dirname(path.dirname(log))
  const usualFolders = [folderOf(usual)]
  const gameFolders = [old, last].map(folderOf)
  expect(await findGameLog({ ...nowhere, gameFolders, usualFolders })).toBe(last)
  expect(await findGameLog({ ...nowhere, usualFolders })).toBe(usual)
  await utimes(usual, new Date(2090, 1), new Date(2090, 1))
  expect(await findGameLog({ ...nowhere, gameFolders, usualFolders })).toBe(usual)
  expect(await findGameLog(nowhere)).toBeNull()
})

it('finds the one Epic installed, on any disk and with the name Epic gives it', async () => {
  const log = path.join(root, 'other disk', 'PathOfExile2', 'logs', 'Client.txt')
  const first = path.join(root, 'other disk', 'PathOfExile', 'logs', 'Client.txt')
  for (const file of [log, first]) {
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, '')
  }
  const lists = path.join(root, 'Manifests')
  await mkdir(lists)
  const list = (name: string, about: unknown): Promise<void> =>
    writeFile(path.join(lists, name), typeof about === 'string' ? about : JSON.stringify(about))
  const folderOf = (file: string): string => path.dirname(path.dirname(file))
  await list('a.item', { InstallLocation: folderOf(log) })
  await list('b.item', { InstallLocation: folderOf(first) })
  await list('c.item', 'half of a fi')
  await list('d.item', 'null')
  expect(await findGameLog({ ...nowhere, epicLists: [lists] })).toBe(log)
  expect(await findGameLog({ ...nowhere, epicLists: [path.join(root, 'none')] })).toBeNull()
})

// Drive letters exist only on Windows: the Windows part of the checks runs these two.
const onWindows = it.runIf(process.platform === 'win32')

onWindows('looks where Epic installs by itself', () => {
  expect(windowsGamePlaces().usualFolders).toContain('C:\\Program Files\\Epic Games\\PathOfExile2')
})

onWindows('does not ask twice for a disk that is not there', async () => {
  const log = await game('mine')
  const asked = vi.mocked(stat)
  asked.mockClear()
  const missing = 'Q:\\'
  const usualFolders = [
    ...['a', 'b', 'c'].map((name) => path.join(missing, name, 'Path of Exile 2')),
    path.dirname(path.dirname(log))
  ]
  expect(await findGameLog({ ...nowhere, usualFolders })).toBe(log)
  expect(asked.mock.calls.filter(([place]) => String(place).startsWith(missing))).toHaveLength(1)
})

it('takes the folder the game is in, as the one Steam opens or the one of its maker', async () => {
  const log = await game('common')
  expect(await gameLogIn(path.join(root, 'common'))).toBe(log)
  const epic = path.join(root, 'Epic Games', 'PathOfExile2', 'logs', 'Client.txt')
  await mkdir(path.dirname(epic), { recursive: true })
  await writeFile(epic, '')
  expect(await gameLogIn(path.join(root, 'Epic Games'))).toBe(epic)
})

it('accepts only a folder that has the log of the game', async () => {
  const log = await game('mine')
  const logs = path.dirname(log)
  expect(await gameLogIn(path.dirname(logs))).toBe(log)
  expect(await gameLogIn(logs)).toBe(log)
  await writeFile(path.join(root, 'Client.txt'), '')
  expect(await gameLogIn(root)).toBeNull()
  expect(await gameLogIn('\\\\server\\game')).toBeNull()
  expect(await gameLogIn('mine')).toBeNull()
  // The same folder, written as one of another PC.
  const far = `${path.sep}${path.dirname(logs)}`
  expect(await gameLogIn(far)).toBeNull()
  expect(await findGameLog({ ...nowhere, gameFolders: [far] })).toBeNull()
})

it('does not take the first game for the second', async () => {
  // The second is how Epic writes it.
  for (const name of ['Path of Exile', 'PathOfExile']) {
    const folder = path.join(root, name)
    await mkdir(path.join(folder, 'logs'), { recursive: true })
    await writeFile(path.join(folder, 'logs', 'Client.txt'), '')
    expect(await gameLogIn(folder)).toBeNull()
    expect(await gameLogIn(path.join(folder, 'logs'))).toBeNull()
  }
})
