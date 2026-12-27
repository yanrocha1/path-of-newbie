import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { BroughtBuilds } from './brought-builds'
import { GAME } from './pretend-game.test-support'

let folder = ''
const data = async () => GAME
const file = (name: string, more: object = {}): string =>
  JSON.stringify({ name, ascendancy: 'Witch3', passives: ['p1', 'p2'], skills: ['c'], ...more })
const open = (): BroughtBuilds => new BroughtBuilds(folder, data, () => 1_000)
const from = (name: string) => ({ fileName: `${name}.build`, site: 'guia.com', text: file(name) })

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-brought-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

it('keeps each variant with its name, newest first, after the app closes', async () => {
  const builds = open()
  await builds.add(from('Early'))
  const late = await builds.add(from('Late'))
  const list = await open().list()
  expect(list.map(({ name }) => name)).toEqual(['Late', 'Early'])
  expect(list[0]).toMatchObject({
    id: late,
    site: 'guia.com',
    className: 'Witch',
    ascendancy: 'Lich',
    points: 2,
    gems: 1
  })
  expect(await open().read(late)).toMatchObject({
    fileName: 'Late.build',
    text: file('Late')
  })
})

it('takes the same file once, and names one without a name by its file', async () => {
  const builds = open()
  const first = await builds.add(from('One'))
  await builds.add(from('Two'))
  const again = await builds.add(from('One'))
  expect(again).not.toBe(first)
  expect((await builds.list()).map(({ name }) => name)).toEqual(['One', 'Two'])
  await builds.add({ fileName: 'Mapa_final.build', site: '', text: file('') })
  expect((await builds.list())[0]?.name).toBe('Mapa final')
})

it('refuses what is no build, an id it did not give and a damaged file', async () => {
  const builds = open()
  await expect(builds.add({ fileName: 'a.build', site: '', text: '<html>' })).rejects.toThrow(
    /bad-file/
  )
  await builds.add(from('One'))
  for (const id of ['..', '../poe2-build.json', '', undefined, 3]) {
    await expect(builds.read(id)).rejects.toThrow(/not a brought build/)
  }
  const place = path.join(folder, 'poe2-brought-builds')
  const [kept] = await readdir(place)
  await writeFile(path.join(place, String(kept)), '{')
  expect(await builds.list()).toEqual([])
})

it('keeps only the newest', async () => {
  const builds = open()
  for (let count = 0; count < 32; count += 1) {
    await builds.add(from(`Build ${count}`))
  }
  const names = (await builds.list()).map(({ name }) => name)
  expect(names).toHaveLength(30)
  expect(names[0]).toBe('Build 31')
})
