import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FoundBuilds } from './found-builds'

const xml = (attrs: string, root = 'PathOfBuilding2'): string =>
  `<?xml version="1.0"?>\n<${root}>\n<Build ${attrs}>\n</Build></${root}>`

let home: string
let pob: string

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'poe2-found-'))
  pob = path.join(home, 'Path of Building (PoE2)')
  await mkdir(path.join(pob, 'Builds', 'Alts'), { recursive: true })
})
afterEach(() => rm(home, { recursive: true, force: true }))

const found = (documents = [home, path.join(home, 'nowhere')]): FoundBuilds =>
  new FoundBuilds(
    () => documents,
    async () => ({
      nodes: new Map(),
      starts: new Map(),
      classes: new Map(),
      gems: new Map(),
      uniques: new Map(),
      ascendancies: new Map([
        ['Witch3', { className: 'Witch', classInternalId: 1, ascendancy: 'Lich' }]
      ])
    })
  )

describe('FoundBuilds', () => {
  it('lists the builds of this game, in folders too, and never says where they are', async () => {
    await writeFile(
      path.join(pob, 'Builds', 'Minha Lich.xml'),
      xml('level="92" className="Witch" ascendClassName="Lich"')
    )
    await writeFile(
      path.join(pob, 'Builds', 'Alts', 'Nova.xml'),
      xml('level="1" className="Monk" ascendClassName="None"')
    )
    await writeFile(path.join(pob, 'Builds', 'Antiga.xml'), xml('level="90"', 'PathOfBuilding'))
    await writeFile(path.join(pob, 'Builds', 'nota.txt'), 'x')
    const builds = found()
    const list = await builds.list()
    expect(
      list
        .map(({ name, folder, level, ascendancy }) => [name, folder, level, ascendancy])
        .toSorted()
    ).toEqual([
      ['Minha Lich', null, 92, 'Lich'],
      ['Nova', 'Alts', 1, null]
    ])
    expect(JSON.stringify(list)).not.toContain(path.basename(home))
    const lich = list.find((build) => build.name === 'Minha Lich')
    expect((await builds.read(lich?.id)).fileName).toBe('Minha Lich.xml')
  })

  it('follows the folder picked in Path of Building, but not to another PC', async () => {
    const other = path.join(home, 'R&D')
    await mkdir(other)
    await writeFile(path.join(other, 'Longe.xml'), xml('level="50" className="Druid"'))
    await writeFile(path.join(pob, 'Builds', 'Perto.xml'), xml('level="40" className="Druid"'))
    const settings = (folder: string): Promise<void> =>
      writeFile(
        path.join(pob, 'Settings.xml'),
        `<PathOfBuilding2><Accounts lastAccountName="secret"/><Misc buildPath="${folder}" theme="x"/></PathOfBuilding2>`
      )
    await settings(`${other.replaceAll('&', '&amp;')}/`)
    expect((await found().list()).map((build) => build.name)).toEqual(['Longe'])
    await settings('\\\\server\\share')
    expect((await found().list()).map((build) => build.name)).toEqual(['Perto'])
  })

  it('refuses what it did not list and leaves links alone', async () => {
    const secret = path.join(home, 'fora')
    await mkdir(secret)
    await writeFile(path.join(secret, 'Fora.xml'), xml('level="50" className="Druid"'))
    await symlink(secret, path.join(pob, 'Builds', 'atalho'), 'junction')
    const builds = found()
    expect(await builds.list()).toEqual([])
    await expect(builds.read(path.join(secret, 'Fora.xml'))).rejects.toThrow('invalid-code')
    await expect(builds.read(undefined)).rejects.toThrow('invalid-code')
  })

  it('does not leave its folder when that folder is, or becomes, a link', async () => {
    const secret = path.join(home, 'fora')
    await mkdir(secret)
    await writeFile(path.join(secret, 'Nova.xml'), xml('level="50" className="Druid"'))
    await writeFile(path.join(pob, 'Builds', 'Alts', 'Nova.xml'), xml('level="1"'))
    const builds = found()
    const [nova] = await builds.list()
    await rm(path.join(pob, 'Builds', 'Alts'), { recursive: true })
    await symlink(secret, path.join(pob, 'Builds', 'Alts'), 'junction')
    await expect(builds.read(nova?.id)).rejects.toThrow('invalid-code')
    await rm(path.join(pob, 'Builds'), { recursive: true })
    await symlink(secret, path.join(pob, 'Builds'), 'junction')
    expect(await found().list()).toEqual([])
  })

  it('is not held up by broken settings', async () => {
    await writeFile(path.join(pob, 'Builds', 'Perto.xml'), xml('level="40"'))
    for (const broken of ['<Misc ', '<Misc buildPath="']) {
      await writeFile(path.join(pob, 'Settings.xml'), broken.repeat(50_000))
      const before = performance.now()
      expect(await found().list()).toHaveLength(1)
      expect(performance.now() - before).toBeLessThan(1_000)
    }
  })

  describe('of the game’s own planner', () => {
    const planned = JSON.stringify({ ascendancy: 'Witch3', passives: ['invented1'] })
    let planner: string
    beforeEach(async () => {
      planner = path.join(home, 'My Games', 'Path of Exile 2', 'BuildPlanner')
      await mkdir(planner, { recursive: true })
    })

    it('are listed beside the others, saying where they come from', async () => {
      await writeFile(path.join(pob, 'Builds', 'Perto.xml'), xml('level="40"'))
      await writeFile(path.join(planner, 'Do guia.build'), planned)
      await writeFile(path.join(planner, 'Torta.build'), '{"passives":')
      await writeFile(path.join(planner, 'Outra.xml'), xml('level="40"'))
      await writeFile(path.join(planner, 'Grande.build'), ' '.repeat(1024 * 1024 + 1))
      const builds = found()
      const list = await builds.list()
      expect(
        list
          .map(({ name, origin, level, ascendancy }) => [name, origin, level, ascendancy])
          .toSorted()
      ).toEqual([
        ['Do guia', 'game-planner', null, 'Lich'],
        ['Perto', 'path-of-building', 40, null]
      ])
      const id = list.find(({ origin }) => origin === 'game-planner')?.id
      expect(await builds.read(id)).toMatchObject({ fileName: 'Do guia.build', text: planned })
    })

    it('are the newest when there are more than the list shows', async () => {
      const long = new Date('2020-01-01T00:00:00Z')
      for (let index = 0; index < 101; index += 1) {
        const file = path.join(planner, `a${index}.build`)
        await writeFile(file, planned)
        await utimes(file, long, long)
      }
      await writeFile(path.join(planner, 'z.build'), planned)
      const list = await found().list()
      expect(list).toHaveLength(100)
      expect(list[0]?.name).toBe('z')
    })

    it('are not looked for on another PC', async () => {
      await writeFile(path.join(planner, 'Do guia.build'), planned)
      expect(await found([home]).list()).toHaveLength(1)
      // The same folder, by an address that begins as another PC's does.
      expect(await found([`/${home}`]).list()).toEqual([])
    })

    it('are not looked for through a link', async () => {
      const elsewhere = path.join(home, 'elsewhere')
      await mkdir(elsewhere)
      await writeFile(path.join(elsewhere, 'Alheia.build'), planned)
      await symlink(elsewhere, path.join(planner, 'atalho'), 'junction')
      expect(await found().list()).toEqual([])
      await rm(planner, { recursive: true })
      await symlink(elsewhere, planner, 'junction')
      expect(await found().list()).toEqual([])
    })
  })
})
