import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { FilterState } from '../../../shared/poe2/session-help'
import { baseListReader } from './base-list'
import { filterFolder } from './filter-folder'
import { filterSteps } from './filter-steps-file'
import { createSessionHelpDesk } from './session-help-desk'
import { helpChoices, SESSION_HELP_FILE, vendorLevels } from './session-help-file'

const readBases = baseListReader(path.resolve('resources/pob-engine/pob'))
const OURS = 'Path of Newbie.filter'

let root: string
let game: string
let clock: number
let launchedAt: number | null
let desk: ReturnType<typeof open>

const open = () =>
  createSessionHelpDesk({
    choices: helpChoices(path.join(root, 'app')),
    levels: vendorLevels(path.join(root, 'app')),
    files: filterFolder({
      documents: [path.join(root, 'Documents')],
      homes: [root],
      system: [],
      appData: path.join(root, 'app')
    }),
    steps: filterSteps(path.join(root, 'app')),
    bases: readBases,
    person: async () => null,
    withoutBuild: async () => null,
    isBuildGone: async () => false,
    measure: async () => null,
    isGameOpen: () => true,
    launchedAt: () => launchedAt,
    changed: () => {},
    wait: 60_000
  })

/** The game writes its settings, a minute after the last time. */
async function gameSays(filter: string, loaded?: string): Promise<void> {
  const file = path.join(game, 'poe2_production_Config.ini')
  const lines = ['[UI]', 'account_name=nobody', `item_filter=${filter}`]
  await writeFile(
    file,
    [
      ...lines,
      ...(loaded === undefined ? [] : [`item_filter_loaded_successfully=${loaded}`]),
      ''
    ].join('\r\n')
  )
  clock += 60_000
  await utimes(file, clock / 1000, clock / 1000)
}
/** What the next look at the settings alone tells. */
const glance = async (): Promise<Pick<FilterState, 'todo' | 'inGame'>> => {
  const { todo, inGame } = (await desk.look()).filter
  return { todo, inGame }
}
/** The app only tells what two in a row agree on. */
const now = async (): ReturnType<typeof glance> => {
  await glance()
  return glance()
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-in-game-'))
  game = path.join(root, 'Documents', 'My Games', 'Path of Exile 2')
  await mkdir(game, { recursive: true })
  await mkdir(path.join(root, 'app'))
  await writeFile(path.join(game, 'Mine.filter'), 'Show')
  clock = Date.now()
  launchedAt = null
  await gameSays('Mine.filter', 'Mine.filter')
  desk = open()
  await desk.setFilter(true)
  await desk.settled()
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('stops asking to choose the filter once the game says it is the one', async () => {
  expect(await now()).toEqual({ todo: 'choose', inGame: null })
  await gameSays(OURS, OURS)
  expect(await now()).toEqual({ todo: null, inGame: null })
})

it('tells of another filter only when the game says so after the answer, until told it is on purpose', async () => {
  await now()
  await desk.seen('filter')
  expect(await now()).toEqual({ todo: null, inGame: null })
  await gameSays('Mine.filter', 'Mine.filter')
  expect(await now()).toEqual({ todo: null, inGame: 'other' })
  await desk.seen('other-filter')
  await gameSays('Mine.filter', 'Mine.filter')
  expect(await now()).toEqual({ todo: null, inGame: null })
  desk = open()
  await desk.settled()
  expect(await now()).toEqual({ todo: null, inGame: null })
  await desk.setFilter(false)
  await desk.setFilter(true)
  await desk.settled()
  await desk.seen('filter')
  await gameSays('Mine.filter', 'Mine.filter')
  expect(await now()).toEqual({ todo: null, inGame: 'other' })
})

it('tells that the filter did not load, and of nothing the game does not say', async () => {
  await gameSays(OURS, 'Mine.filter')
  expect(await now()).toEqual({ todo: null, inGame: 'failed' })
  await desk.seen('filter')
  expect(await now()).toEqual({ todo: null, inGame: null })
  await gameSays(OURS, 'path of newbie')
  expect((await now()).inGame).toBe(process.platform === 'win32' ? null : 'failed')
  for (const nothing of [undefined, '']) {
    await gameSays(OURS, nothing)
    expect(await now()).toEqual({ todo: null, inGame: null })
  }
  await gameSays('')
  expect(await now()).toEqual({ todo: null, inGame: null })
})

it('believes no name that was read in the middle of being written', async () => {
  await gameSays(OURS, OURS)
  expect(await now()).toEqual({ todo: null, inGame: null })
  await gameSays('Path of N')
  expect(await glance()).toEqual({ todo: null, inGame: null })
  await gameSays(OURS, 'Path of')
  expect(await glance()).toEqual({ todo: null, inGame: null })
  await gameSays(OURS, OURS)
  expect(await now()).toEqual({ todo: null, inGame: null })
  await gameSays('Mine.filter', 'Mine.filter')
  expect(await glance()).toEqual({ todo: null, inGame: null })
  expect(await glance()).toEqual({ todo: null, inGame: 'other' })
})

const changeIt = async (): Promise<number> => {
  await gameSays(OURS, OURS)
  await now()
  await desk.setBase('simple')
  await desk.settled()
  return Date.now()
}

it('never takes new settings for a proof that the filter was loaded again', async () => {
  await changeIt()
  expect(await now()).toEqual({ todo: 'reload', inGame: null })
  await gameSays(OURS, OURS)
  expect(await now()).toEqual({ todo: 'reload', inGame: null })
})

it('stops asking to load it again once the game began after the last change', async () => {
  launchedAt = Date.now() - 60_000
  const at = await changeIt()
  expect((await now()).todo).toBe('reload')
  launchedAt = at + 5_000
  expect((await now()).todo).toBeNull()
})

it('opens the choices 0.9 left, and keeps what they say', async () => {
  const file = path.join(root, 'app', SESSION_HELP_FILE)
  const { seenAt: _, quietOther: __, ...before } = JSON.parse(await readFile(file, 'utf8'))
  await writeFile(file, JSON.stringify({ ...before, todo: null }))
  desk = open()
  await desk.settled()
  expect((await desk.get()).filter).toMatchObject({ on: true, base: 'Mine.filter', todo: null })
  expect((await now()).inGame).toBe('other')
})
