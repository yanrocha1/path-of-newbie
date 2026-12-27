import type * as Disk from 'node:fs/promises'
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { documentFolders } from '../build/found-builds'
import { baseListReader } from './base-list'
import { filterFolder } from './filter-folder'
import { filterSteps } from './filter-steps-file'
import { filterText } from './filter-text'
import { createSessionHelpDesk } from './session-help-desk'
import { helpChoices, vendorLevels } from './session-help-file'

/** What Windows answers to the next reads of the person's files and changes of the filter: a code for each, and then it works. */
const refusals = vi.hoisted(() => ({
  read: [] as string[],
  write: [] as string[],
  rename: [] as string[],
  rm: [] as string[]
}))
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Disk>()
  const refuse = (kind: keyof typeof refusals): void => {
    const code = refusals[kind].shift()
    if (code) {
      throw Object.assign(new Error(code), { code })
    }
  }
  const isOfFilter = (file: unknown): boolean =>
    /path[- ]of[- ]newbie/i.test(path.basename(String(file)))
  return {
    ...real,
    readFile: async (...args: Parameters<typeof real.readFile>) => {
      if (String(args[0]).endsWith('_Config.ini')) {
        refuse('read')
      }
      return real.readFile(...args)
    },
    open: async (...args: Parameters<typeof real.open>) => {
      if (String(args[0]).endsWith('Mine.filter')) {
        refuse('read')
      }
      const file = await real.open(...args)
      if (isOfFilter(args[0]) && refusals.write.length > 0) {
        const write = file.writeFile.bind(file)
        file.writeFile = async (text) => {
          // A full disk takes a part of it first.
          await write(String(text).slice(0, 100))
          refuse('write')
        }
      }
      return file
    },
    rename: async (from: string, to: string) => {
      if (isOfFilter(to)) {
        refuse('rename')
      }
      return real.rename(from, to)
    },
    rm: async (...args: Parameters<typeof real.rm>) => {
      if (String(args[0]).endsWith('.filter')) {
        refuse('rm')
      }
      return real.rm(...args)
    }
  }
})

const OURS = 'Path of Newbie.filter'
const bases = await baseListReader(path.resolve('resources/pob-engine/pob'))()
const first = filterText([], null, bases)
const second = filterText([], 'Show', bases)

let home: string
let game: string
let files: ReturnType<typeof filterFolder>

const gameIn = async (...documents: string[]): Promise<string> => {
  const folder = path.join(home, ...documents, 'My Games', 'Path of Exile 2')
  await mkdir(path.join(folder, 'BuildPlanner'), { recursive: true })
  await writeFile(path.join(folder, 'Mine.filter'), 'Show # mine')
  await writeFile(path.join(folder, 'BuildPlanner', 'mine.build'), '{}')
  await writeFile(path.join(folder, 'poe2_production_Config.ini'), 'item_filter=Mine.filter\n')
  return folder
}
/** All that is in a folder, with what it says. */
async function all(folder: string): Promise<Record<string, string>> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  return Object.fromEntries(
    await Promise.all(
      entries
        .filter((entry) => entry.isFile())
        .map(async (entry) => {
          const file = path.join(entry.parentPath, entry.name)
          return [path.relative(folder, file), await readFile(file, 'utf8')] as const
        })
    )
  )
}

beforeEach(async () => {
  Object.values(refusals).forEach((some) => some.splice(0))
  home = await mkdtemp(path.join(tmpdir(), 'poe2-filter-folder-'))
  // As in a Windows in Portuguese with OneDrive: Documents is somewhere else, and has another name.
  game = await gameIn('OneDrive', 'Documentos')
  files = filterFolder({
    documents: documentFolders({ documents: path.join(home, 'Documents'), homes: [home], env: {} }),
    homes: [home],
    system: [],
    appData: path.join(home, 'app')
  })
})
afterEach(() => rm(home, { recursive: true, force: true }))

it('finds the game in OneDrive, and changes nothing there but its own file', async () => {
  const before = await all(game)
  expect(await files.look()).toMatchObject({ inUse: 'Mine.filter', hasOurs: false })
  expect(await files.write(first)).toBe('new')
  expect(await files.write(first)).toBe('same')
  expect(await files.write(second)).toBe('changed')
  expect(await all(game)).toEqual({ ...before, [OURS]: second })
  await files.remove()
  expect(await all(game)).toEqual(before)
})

it('writes where the game was last open, and cleans both places', async () => {
  const older = await gameIn('Documents')
  const longAgo = new Date(2020, 0, 1)
  await utimes(path.join(older, 'poe2_production_Config.ini'), longAgo, longAgo)
  await files.write(first)
  expect(await readdir(older)).not.toContain(OURS)
  expect(await readdir(game)).toContain(OURS)
  await writeFile(path.join(older, OURS), first)
  await files.remove()
  expect([...(await readdir(older)), ...(await readdir(game))]).not.toContain(OURS)
})

it('keeps the whole old file when the disk is full, and leaves no rest behind', async () => {
  const before = await all(game)
  refusals.write.push('ENOSPC')
  await expect(files.write(first)).rejects.toThrow('ENOSPC')
  expect(await all(game)).toEqual(before)

  await files.write(first)
  refusals.write.push('ENOSPC')
  await expect(files.write(second)).rejects.toThrow('ENOSPC')
  expect(await all(game)).toEqual({ ...before, [OURS]: first })
  expect(await files.write(second)).toBe('changed')
})

it('does not take for gone a filter that something holds for a moment', async () => {
  // The settings of the game, and then the filter itself.
  refusals.read.push('EBUSY')
  expect((await files.look())?.inUse).toBe('Mine.filter')
  refusals.read.push('EBUSY', 'EPERM')
  expect(await files.read('Mine.filter')).toBe('Show # mine')
  expect(refusals.read).toEqual([])
  await rm(path.join(game, 'Mine.filter'))
  expect(await files.read('Mine.filter')).toBeNull()
})

it('waits for the game to finish reading', async () => {
  await files.write(first)
  refusals.rename.push('EPERM', 'EBUSY')
  expect(await files.write(second)).toBe('changed')
  expect(await readFile(path.join(game, OURS), 'utf8')).toBe(second)
  refusals.rm.push('EBUSY')
  await files.remove()
  expect(await readdir(game)).not.toContain(OURS)
})

it('stays on while its file cannot be erased, so that the person can turn it off again', async () => {
  await mkdir(path.join(home, 'app'))
  const desk = createSessionHelpDesk({
    choices: helpChoices(path.join(home, 'app')),
    levels: vendorLevels(path.join(home, 'app')),
    files,
    steps: filterSteps(path.join(home, 'app')),
    bases: async () => bases,
    person: async () => null,
    withoutBuild: async () => null,
    isBuildGone: async () => false,
    measure: async () => null,
    isGameOpen: () => true,
    changed: () => {}
  })
  await desk.setFilter(true)
  await desk.settled()
  expect(await readdir(game)).toContain(OURS)
  refusals.rm.push(...Array.from({ length: 5 }, () => 'EBUSY'))
  await expect(desk.setFilter(false)).rejects.toThrow('EBUSY')
  expect((await desk.get()).filter.on).toBe(true)
  await desk.setFilter(false)
  expect((await desk.get()).filter.on).toBe(false)
  expect(await readdir(game)).not.toContain(OURS)
})
