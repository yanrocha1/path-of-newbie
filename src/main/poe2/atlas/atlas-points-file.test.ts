import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ATLAS_POINTS_MAX, readAtlasPointsText } from '../../../shared/poe2/atlas/atlas-points-text'
import { ATLAS_POINTS_FILE, AtlasPointsFile, DAMAGED_POINTS_FILE } from './atlas-points-file'

const atlas = { label: 'A', trees: { main: { placed: [101] } }, answers: { goals: [] } }
const POINTS = { atlases: { a: atlas }, of: { mine: 'a' }, guessed: { mine: 70 }, untold: false }

let folder: string
let points: AtlasPointsFile
const file = (): string => path.join(folder, ATLAS_POINTS_FILE)

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-points-'))
  points = new AtlasPointsFile(folder)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => rm(folder, { recursive: true, force: true }))

const text = (...placed: number[]): string =>
  JSON.stringify({ ...POINTS, atlases: { a: { ...atlas, trees: { main: { placed } } } } })
const read = async (): Promise<string | null> => (await points.read()).text

it('has none at first, and gives back what was kept, also when the app opens again', async () => {
  expect(await points.read()).toEqual({ text: null, hasDamaged: false })
  await points.keep(text(1))
  expect(await new AtlasPointsFile(folder).read()).toEqual({ text: text(1), hasDamaged: false })
  expect(await readdir(folder)).toEqual([ATLAS_POINTS_FILE])
})

it('ends with the last of many, and answers none before it is on the disk', async () => {
  const seen = await Promise.all(
    [1, 2, 3].map(async (point) => {
      await points.keep(text(point))
      return readFile(file(), 'utf8')
    })
  )
  expect(seen).toEqual([text(3), text(3), text(3)])
  // What was asked for before is there when it is read.
  void points.keep(text(4))
  expect(await read()).toBe(text(4))
})

it('leaves the file whole when a writing stopped half way', async () => {
  await points.keep(text(1))
  await writeFile(`${file()}.tmp`, 'hal')
  expect(await read()).toBe(text(1))
  await points.keep(text(2))
  expect(await readdir(folder)).toEqual([ATLAS_POINTS_FILE])
})

it('does not say there is none when it does not open, and says when nothing was kept', async () => {
  await mkdir(file())
  await expect(points.read()).rejects.toThrow()
  await writeFile(path.join(file(), 'x'), '')
  await expect(points.keep(text(1))).rejects.toThrow()
  await rm(file(), { recursive: true })
  await points.keep(text(2))
  expect(await read()).toBe(text(2))
})

const aside = (): string => path.join(folder, DAMAGED_POINTS_FILE)

it('puts a damaged file aside as it was, only the last one, and says so at every opening', async () => {
  for (const damaged of [text(1).slice(0, 60), text(2).slice(0, 80), '[]', '{"atlases":7}']) {
    await rm(aside(), { force: true })
    await writeFile(file(), damaged)
    expect(await points.read()).toEqual({ text: null, hasDamaged: true })
    expect(await readFile(aside(), 'utf8')).toBe(damaged)
    expect(await readdir(folder)).toEqual([DAMAGED_POINTS_FILE])
  }
  await points.keep(text(3))
  expect(await new AtlasPointsFile(folder).read()).toEqual({ text: text(3), hasDamaged: true })
  await writeFile(file(), `${text(4)}}`)
  await points.read()
  expect(await readFile(aside(), 'utf8')).toBe(`${text(4)}}`)
  expect(await readdir(folder)).toEqual([DAMAGED_POINTS_FILE])
})

it('does not lose the copy that has something to one with nothing in it', async () => {
  await writeFile(file(), `${text(1)}}`)
  await points.read()
  await writeFile(file(), '\0\0\0')
  expect(await points.read()).toEqual({ text: null, hasDamaged: true })
  expect(await readFile(aside(), 'utf8')).toBe(`${text(1)}}`)
})

const ANSWERED =
  '{"atlases":{"a":{"label":"Monk · arco","trees":{"main":{"placed":[101,102],"passed":[103],' +
  '"plan":{"parts":[{"why":[{"rule":"goal","value":"currency"}],"steps":[{"point":104}]}]}}},' +
  '"answers":{"profile":{"clear":"fast"},"goals":["curr'

it('forgets the answers in the copy too, before the points say that it was done', async () => {
  await writeFile(file(), ANSWERED)
  await points.read()
  await points.keep(text(1))
  expect(await readFile(aside(), 'utf8')).toBe(ANSWERED)
  // The copy does not let itself be written: neither is the rest, and the next try does both.
  await mkdir(`${aside()}.tmp`)
  await expect(points.keep(text(2), true)).rejects.toThrow()
  expect(await read()).toBe(text(1))
  await rm(`${aside()}.tmp`, { recursive: true })
  await points.keep(text(3))
  expect(await readFile(aside(), 'utf8')).toBe(
    '"label":"Monk · arco"\n"placed":[101,102]\n"point":104'
  )
  expect(await read()).toBe(text(3))
})

it('takes only the points of the Atlas', () => {
  const text = JSON.stringify(POINTS)
  const marked = JSON.stringify({ ...POINTS, lossSeen: true })
  expect(readAtlasPointsText(marked)).toBe(marked)
  expect(readAtlasPointsText(text)).toBe(text)
  const more = { ...atlas, level: 70, at: '2026-12-24T01:00:00.000Z', isApart: true }
  expect(() => readAtlasPointsText(JSON.stringify({ ...POINTS, atlases: { more } }))).not.toThrow()
  const { untold: _untold, ...missing } = POINTS
  for (const bad of [
    null,
    POINTS,
    '',
    'text',
    '[]',
    'null',
    missing,
    { ...POINTS, path: 'C:/' },
    { ...POINTS, of: { mine: 7 } },
    { ...POINTS, lossSeen: 'x' },
    { ...POINTS, atlases: { a: { ...atlas, run: 'x' } } },
    { ...POINTS, atlases: { a: { ...atlas, trees: { main: 'x' } } } },
    { ...POINTS, atlases: { a: { ...atlas, constructor: 'x' } } },
    { ...POINTS, guessed: [] },
    `${text}${' '.repeat(ATLAS_POINTS_MAX)}`
  ]) {
    const raw =
      bad === null || bad === POINTS || typeof bad === 'string' ? bad : JSON.stringify(bad)
    expect(() => readAtlasPointsText(raw)).toThrow(/Blocked/)
  }
})
