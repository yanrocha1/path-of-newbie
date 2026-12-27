import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ATLAS_PACKAGE_MAX_BYTES } from '../../../shared/poe2/atlas'
import { madeUpAtlas, madeUpAtlasFile } from '../../../shared/poe2/atlas/made-up-atlas.test-fixture'
import { readAtlasFile } from './atlas-file'

let folder: string
let file: string
const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-atlas-'))
  file = path.join(folder, 'atlas.json')
  warn.mockClear()
})

afterEach(() => rm(folder, { recursive: true, force: true }))

it('reads a good file, with or without the mark some Windows editors put first', async () => {
  for (const mark of ['', '\uFEFF']) {
    await writeFile(file, mark + JSON.stringify(madeUpAtlasFile()))
    expect(await readAtlasFile(folder)).toEqual(madeUpAtlas())
  }
  expect(warn).not.toHaveBeenCalled()
})

it('is quiet without the file, and says why it did not use one', async () => {
  expect(await readAtlasFile(folder)).toBeNull()
  expect(warn).not.toHaveBeenCalled()
  await writeFile(file, JSON.stringify({ ...madeUpAtlasFile(), trees: [] }))
  expect(await readAtlasFile(folder)).toBeNull()
  expect(warn.mock.lastCall?.[0]).toContain('trees: exactly one')
})

it('refuses a file past the limit, a folder and a link', async () => {
  const good = JSON.stringify(madeUpAtlasFile())
  await writeFile(file, good + ' '.repeat(ATLAS_PACKAGE_MAX_BYTES))
  expect(await readAtlasFile(folder)).toBeNull()
  await rm(file)
  await mkdir(file)
  expect(await readAtlasFile(folder)).toBeNull()
  await rm(file, { recursive: true })
  await writeFile(path.join(folder, 'other.json'), good)
  // Windows only lets some accounts make links.
  if (process.platform !== 'win32') {
    await symlink(path.join(folder, 'other.json'), file)
    expect(await readAtlasFile(folder)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(3)
  }
})
