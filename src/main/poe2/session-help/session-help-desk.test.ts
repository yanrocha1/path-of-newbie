import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { PersonFolders } from '../game-files/allowed-folders'
import { baseListReader } from './base-list'
import { filterFolder } from './filter-folder'
import { filterSteps } from './filter-steps-file'
import type { HelpedPerson } from './piece-statuses'
import { createSessionHelpDesk } from './session-help-desk'
import { helpChoices, SESSION_HELP_FILE, vendorLevels } from './session-help-file'

const readBases = baseListReader(path.resolve('resources/pob-engine/pob'))
const OURS = 'Path of Newbie.filter'
const THEIRS = 'Hide\n  BaseType == "Crude Bow"\n'

let root: string
let game: string
let who: HelpedPerson | null
let isGameOpen: boolean | null
let isBuildGone: boolean
let measured: number
let desk: ReturnType<typeof open>

const buildOf = (base: string): Poe2Build =>
  ({
    sets: {
      items: ['1', '2'].map((id) => ({
        id,
        slots: {
          'Weapon 1': { name: 'Dawn Song', base: id === '1' ? base : 'Gemini Bow', rarity: 'RARE' }
        }
      }))
    }
  }) as unknown as Poe2Build
const at = (level: number, more: Partial<HelpedPerson> = {}): HelpedPerson => ({
  character: 'c1',
  buildKey: 'b1',
  build: buildOf('Warden Bow'),
  itemSetId: '1',
  level,
  worn: [],
  ...more
})
const open = (lookAgain?: number) => {
  const person: PersonFolders = {
    documents: [path.join(root, 'Documents')],
    homes: [root],
    system: [],
    appData: path.join(root, 'app')
  }
  return createSessionHelpDesk({
    choices: helpChoices(path.join(root, 'app')),
    levels: vendorLevels(path.join(root, 'app')),
    files: filterFolder(person),
    steps: filterSteps(path.join(root, 'app')),
    bases: readBases,
    person: async () => who,
    withoutBuild: async () => null,
    isBuildGone: async () => isBuildGone,
    measure: async () => {
      measured += 1
      return 'good'
    },
    isGameOpen: () => isGameOpen,
    changed: () => {},
    wait: 60_000,
    lookAgain
  })
}
const inGame = (name: string): string => path.join(game, name)
const ours = (): Promise<string> => readFile(inGame(OURS), 'utf8')
const settle = async () => {
  await desk.settled()
  return desk.get()
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-filter-'))
  game = path.join(root, 'Documents', 'My Games', 'Path of Exile 2')
  await mkdir(path.join(game, 'OnlineFilters'), { recursive: true })
  await mkdir(path.join(root, 'app'))
  await writeFile(inGame('Mine.filter'), THEIRS)
  await writeFile(inGame('OnlineFilters/aBc12'), '#Online Item Filter\n#name:From the site\nShow\n')
  await writeFile(
    inGame('poe2_production_Config.ini'),
    '[UI]\naccount_name=nobody\nitem_filter=Mine.filter\n'
  )
  who = at(20)
  isGameOpen = true
  isBuildGone = false
  measured = 0
  desk = open()
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('writes nothing in the folder of the game until the person turns it on', async () => {
  const before = (await readdir(game)).toSorted()
  expect((await settle()).filter).toMatchObject({ on: false, made: null })
  expect((await readdir(game)).toSorted()).toEqual(before)
})

it('goes on top of the filter in use, and leaves with only its own file', async () => {
  const before = (await readdir(game)).toSorted()
  await desk.setFilter(true)
  const { filter } = await settle()
  expect(filter).toMatchObject({
    on: true,
    trouble: null,
    base: 'Mine.filter',
    made: { level: 20, slots: ['Weapon 1'] },
    todo: 'choose'
  })
  expect(filter.bases.map(({ name }) => name)).toEqual(['Mine', 'From the site'])
  expect(await ours()).toContain(THEIRS)
  await desk.setFilter(false)
  expect((await readdir(game)).toSorted()).toEqual(before)
  expect(await readFile(inGame('Mine.filter'), 'utf8')).toBe(THEIRS)
})

it('never writes over nor erases a file it did not write, or that the person changed', async () => {
  await writeFile(inGame(OURS), 'Show # of a friend')
  await desk.setFilter(true)
  expect((await settle()).filter).toMatchObject({ trouble: 'taken', made: null })
  await desk.setFilter(false)
  expect(await ours()).toBe('Show # of a friend')

  await rm(inGame(OURS))
  await desk.setFilter(true)
  await settle()
  const edited = `${await ours()}Show\n`
  await writeFile(inGame(OURS), edited)
  who = at(40)
  expect((await settle()).filter.trouble).toBe('taken')
  await desk.setFilter(false)
  expect(await ours()).toBe(edited)
})

it('changes by itself with the level and with the stage, and asks to load it again', async () => {
  await desk.setFilter(true)
  await settle()
  await desk.seen('filter')
  const first = await ours()
  who = at(21)
  expect((await settle()).filter.todo).toBeNull()
  expect(await ours()).toBe(first)
  who = at(28)
  expect((await settle()).filter.todo).toBe('reload')
  const second = await ours()
  expect(second).not.toBe(first)
  await desk.seen('filter')
  who = at(28, { itemSetId: '2' })
  isGameOpen = false
  // A game that opens later reads the new one.
  expect((await settle()).filter.todo).toBeNull()
  expect(await ours()).toContain('Gemini Bow')
})

it('does not empty the file while nobody is known, and measures a piece once', async () => {
  who = at(20, {
    worn: [
      { slot: 'Weapon 1', text: 'Item Class: Bows\nRarity: Rare\nMy Song\nCrude Bow\n--------' }
    ]
  })
  await desk.setFilter(true)
  await settle()
  await settle()
  expect(measured).toBe(1)
  const text = await ours()
  who = null
  desk = open()
  expect((await settle()).filter).toMatchObject({ on: true, trouble: null })
  expect(await ours()).toBe(text)
})

it('stops looking for the pieces of a build the person removed, before and after a restart', async () => {
  await desk.setFilter(true)
  await settle()
  const text = await ours()
  expect(text).toContain('Warden Bow')
  who = null
  isBuildGone = true
  expect((await settle()).filter).toMatchObject({
    trouble: null,
    made: { level: null, slots: [], knowsBuild: false }
  })
  expect(await ours()).not.toContain('Warden Bow')
  expect(await ours()).toContain(THEIRS)

  await writeFile(inGame(OURS), text)
  desk = open()
  await settle()
  expect(await ours()).not.toContain('Warden Bow')
})

it('says that the filter below is gone, and keeps the last one made', async () => {
  await desk.setFilter(true)
  await settle()
  const text = await ours()
  await rm(inGame('Mine.filter'))
  who = at(40)
  expect((await settle()).filter.trouble).toBe('base-gone')
  expect(await ours()).toBe(text)
  await expect(desk.setBase('../../secret.filter')).rejects.toThrow('invalid filter')
  await desk.setBase('simple')
  expect((await settle()).filter.trouble).toBeNull()
  expect(await ours()).not.toContain(THEIRS)
})

it('reminds of the vendors on a level up, once in some levels, until it is turned off', async () => {
  const levelUp = async (level: number) => {
    who = at(level)
    return (await settle()).vendors.reminder
  }
  who = at(12)
  await settle()
  expect(await levelUp(15)).toBeNull()
  expect(await levelUp(16)).toEqual({ level: 16, slots: ['Weapon 1'] })
  await desk.seen('vendors')
  expect(await levelUp(17)).toBeNull()
  expect(await levelUp(19)).toBeNull()
  // Kept through a closed app.
  desk = open()
  await settle()
  expect(await levelUp(20)).toBeNull()
  expect(await levelUp(33)).toEqual({ level: 33, slots: ['Weapon 1'] })
  // Another character, another count.
  who = at(60, { character: 'c2' })
  expect((await settle()).vendors.reminder).toBeNull()
  await desk.setVendors(false)
  expect(await levelUp(59)).toBeNull()
})

it('a damaged file of choices turns nothing on', async () => {
  await writeFile(path.join(root, 'app', SESSION_HELP_FILE), '{')
  desk = open()
  expect(await desk.get()).toMatchObject({ filter: { on: false }, vendors: { on: false } })
})

it('looks at the filter in use for the first run, and writes nothing', async () => {
  const before = (await readdir(game)).toSorted()
  expect((await desk.look()).filter).toMatchObject({
    on: false,
    isOffByChoice: false,
    folder: 'found',
    under: 'Mine'
  })
  expect((await readdir(game)).toSorted()).toEqual(before)
  expect(await readdir(path.join(root, 'app'))).toEqual([])
})

it('comes in by itself when the folder of the game appears', async () => {
  await rm(path.join(root, 'Documents'), { recursive: true })
  desk = open(20)
  await desk.setFilter(true)
  expect((await settle()).filter).toMatchObject({ on: true, trouble: 'no-folder', made: null })
  await mkdir(game, { recursive: true })
  // The file is there a moment before what is left to do is noted.
  await expect
    .poll(async () => (await desk.get()).filter)
    .toMatchObject({ made: { level: 20 }, trouble: null, todo: 'choose' })
})

it.each([
  ['turned off now', '{"on":false,"turnedOff":true}', true],
  ['turned off before 0.6', '{"on":false,"base":"Mine.filter","todo":null,"vendors":true}', true],
  ['never touched before 0.6', '{"on":false,"base":null,"todo":null,"vendors":true}', false],
  ['damaged', '{"on":fal', false]
])('knows who turned it off on purpose: %s', async (_name, saved, isOffByChoice) => {
  await writeFile(path.join(root, 'app', SESSION_HELP_FILE), saved)
  desk = open()
  expect((await desk.get()).filter).toMatchObject({ on: false, isOffByChoice })
  await desk.setFilter(true)
  expect((await settle()).filter).toMatchObject({ on: true, isOffByChoice: false })
  await desk.setFilter(false)
  desk = open()
  expect((await desk.get()).filter.isOffByChoice).toBe(true)
})
