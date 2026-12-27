import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { readCleaningChange } from '../../../shared/poe2/session-help'
import type { PersonFolders } from '../game-files/allowed-folders'
import { baseListReader } from './base-list'
import { FRESH_MS } from './filter-cleaner'
import { filterFolder } from './filter-folder'
import { FAMILY_NAMES, familyFile } from './filter-reader.test-support'
import { FILTER_BEFORE_FILE, FILTER_STEPS_FILE, filterSteps } from './filter-steps-file'
import type { HelpedPerson } from './piece-statuses'
import { createSessionHelpDesk } from './session-help-desk'
import { helpChoices, SESSION_HELP_FILE, vendorLevels } from './session-help-file'

const readBases = baseListReader(path.resolve('resources/pob-engine/pob'))
const OURS = 'Path of Newbie.filter'
const AI = '22222222-2222-4222-8222-222222222222'
const AI_AFTER = '33333333-3333-4333-8333-333333333333'

let root: string
let game: string
let app: string
let who: HelpedPerson | null
let withoutBuild: string | null
let now: number
/** Each time the file in the game's folder was written, and each notice to load it again. */
let written: number
let notices: number
let desk: ReturnType<typeof open>

const build = {
  source: { kind: 'code' },
  character: { level: 1 },
  sets: {
    trees: [{ index: 1, title: 'all' }],
    skills: [],
    configs: [],
    activeTreeIndex: 1,
    items: [
      {
        id: '1',
        title: 'all',
        slots: { 'Weapon 1': { name: 'x', base: 'Warden Bow', rarity: 'RARE' } }
      }
    ]
  }
} as unknown as Poe2Build
const at = (level: number | null, more: Partial<HelpedPerson> = {}): HelpedPerson => ({
  character: 'c1',
  buildKey: 'played/b1/0',
  build,
  itemSetId: '1',
  level,
  worn: [],
  ...more
})
function open() {
  const person: PersonFolders = {
    documents: [path.join(root, 'Documents')],
    homes: [root],
    system: [],
    appData: app
  }
  const files = filterFolder(person)
  const choices = helpChoices(app)
  return createSessionHelpDesk({
    choices: {
      ...choices,
      write: async (next) => {
        notices += Number(next.todo === 'reload')
        await choices.write(next)
      }
    },
    levels: vendorLevels(app),
    files: {
      ...files,
      write: async (text) => {
        const done = await files.write(text)
        written += Number(done === 'new' || done === 'changed')
        return done
      }
    },
    steps: filterSteps(app),
    bases: readBases,
    person: async () => who,
    withoutBuild: async () => withoutBuild,
    isBuildGone: async () => false,
    measure: async () => 'good',
    isGameOpen: () => true,
    changed: () => {},
    wait: 60_000,
    clock: () => now
  })
}
const inGame = (name: string): string => path.join(game, name)
const ours = (): Promise<string> => readFile(inGame(OURS), 'utf8')
const hides = async (): Promise<number> => (await ours()).match(/^Hide/gm)?.length ?? 0
const filter = async () => {
  await desk.settled()
  return (await desk.get()).filter
}
const suggested = async () => (await filter()).cleaning.suggested
/** The filter on, and the first notice of the game already answered. */
async function begin(person: HelpedPerson): Promise<void> {
  who = person
  await desk.setFilter(true)
  await desk.settled()
  await desk.seen('filter')
}
const personalUse = async (place: number): Promise<void> => {
  for (const [each, name] of FAMILY_NAMES.entries()) {
    await writeFile(inGame(`${name}.filter`), familyFile(each))
  }
  await writeFile(
    inGame('poe2_production_Config.ini'),
    `[UI]\nitem_filter=${FAMILY_NAMES[place]}.filter\n`
  )
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-steps-'))
  game = path.join(root, 'Documents', 'My Games', 'Path of Exile 2')
  app = path.join(root, 'app')
  await mkdir(game, { recursive: true })
  await mkdir(app)
  now = 1_800_000_000_000
  who = null
  withoutBuild = null
  written = 0
  notices = 0
  desk = open()
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('hides nothing until the click, and then asks to load it again', async () => {
  await begin(at(33))
  expect(await suggested()).toBe(1)
  expect(await hides()).toBe(0)
  await desk.clean({ accept: 1 })
  expect(await filter()).toMatchObject({
    todo: 'reload',
    todoAbout: 'cleaner',
    trouble: null,
    cleaning: { step: 1, suggested: null, isFresh: true }
  })
  expect(await hides()).toBeGreaterThan(0)
  // Written as the app writes it: the next look changes nothing.
  const text = await ours()
  desk = open()
  expect((await filter()).cleaning.step).toBe(1)
  expect(await ours()).toBe(text)
})

it('suggests once for each step, only the one of the moment, and never without a level', async () => {
  await begin(at(null))
  expect(await suggested()).toBeNull()
  // In the maps already when this came to the app: one, and not five.
  who = at(80)
  expect(await suggested()).toBeNull()
  await desk.seen('filter')
  expect(await suggested()).toBe(4)
  await desk.clean({ later: 4 })
  expect(await suggested()).toBeNull()
  desk = open()
  who = at(84)
  await filter()
  await desk.seen('filter')
  expect(await suggested()).toBeNull()
  who = at(86)
  await filter()
  await desk.seen('filter')
  expect(await suggested()).toBe(5)
  expect(await hides()).toBe(0)
  await desk.clean({ suggests: false })
  expect(await suggested()).toBeNull()
})

it('goes back one step at a time, and does not ask again for what was too much', async () => {
  await begin(at(80))
  const first = await ours()
  await desk.clean({ accept: 4 })
  const lean = await hides()
  await desk.clean({ tooMuch: true })
  expect((await filter()).cleaning).toMatchObject({ step: 3, isFresh: true })
  expect(await hides()).toBeLessThan(lean)
  await desk.seen('filter')
  expect(await suggested()).toBeNull()
  now += FRESH_MS + 1
  expect((await filter()).cleaning.isFresh).toBe(false)
  await desk.clean({ step: 0 })
  expect(await ours()).toBe(first)
})

it('the step is of each character: somebody new begins with all in sight, and is told', async () => {
  await begin(at(80))
  await desk.clean({ accept: 4 })
  await desk.seen('filter')
  const lean = await ours()
  who = at(3, { character: 'c2', buildKey: 'other/b1/0' })
  expect(await filter()).toMatchObject({
    todo: 'reload',
    todoAbout: 'character',
    cleaning: { step: 0, suggested: null }
  })
  expect(await hides()).toBe(0)
  who = at(80)
  expect((await filter()).cleaning.step).toBe(4)
  expect(await ours()).toBe(lean)
  // Not told who plays, but of a level the last one had long ago.
  who = at(3, { character: null })
  expect((await filter()).cleaning.step).toBe(0)
  // Another build of the same character keeps the step.
  who = at(80, { buildKey: 'played/b2/0' })
  expect((await filter()).cleaning.step).toBe(4)
})

it('somebody new without a build has all in sight, also when the app opens with them', async () => {
  await begin(at(80))
  await desk.clean({ accept: 4 })
  await desk.seen('filter')
  const lean = await ours()
  who = null
  // Not known for a moment, as while the log is read: nothing changes.
  await filter()
  expect(await ours()).toBe(lean)
  withoutBuild = 'c2'
  expect(await filter()).toMatchObject({ todo: 'reload', todoAbout: 'character' })
  expect(await hides()).toBe(0)
  await desk.seen('filter')
  expect(await filter()).toMatchObject({ todo: null })
  who = at(80)
  withoutBuild = null
  expect((await filter()).cleaning.step).toBe(4)
  expect(await ours()).toBe(lean)

  desk = open()
  who = null
  withoutBuild = 'c2'
  await filter()
  expect(await hides()).toBe(0)
})

it('writes and tells once of somebody new without a build, however often the game is read', async () => {
  await begin(at(80))
  await desk.clean({ accept: 4 })
  await desk.seen('filter')
  const lean = await ours()
  const [wrote, told] = [written, notices]

  who = null
  withoutBuild = 'c2'
  for (let read = 0; read < 5; read += 1) {
    await filter()
  }
  expect([written - wrote, notices - told]).toEqual([1, 1])
  await desk.seen('filter')
  // Not known for a moment, and known again.
  for (const known of [null, 'c2', null, 'c2']) {
    withoutBuild = known
    expect(await filter()).toMatchObject({ todo: null, trouble: null })
  }
  expect([written - wrote, notices - told]).toEqual([1, 1])
  for (let opened = 0; opened < 2; opened += 1) {
    desk = open()
    await filter()
    expect(await filter()).toMatchObject({ todo: null, trouble: null })
  }
  expect([written - wrote, notices - told]).toEqual([1, 1])
  expect(await hides()).toBe(0)

  who = at(80)
  withoutBuild = null
  expect((await filter()).cleaning.step).toBe(4)
  await filter()
  expect(await ours()).toBe(lean)
  expect([written - wrote, notices - told]).toEqual([2, 2])
})

it('keeps the filter clean while the one it was cleaned for goes on, known or not', async () => {
  await begin(at(80))
  await desk.clean({ accept: 4 })
  await desk.seen('filter')
  const [wrote, told] = [written, notices]
  for (const isOpenedAgain of [false, true]) {
    desk = isOpenedAgain ? open() : desk
    // Unknown, then with a build nobody can tell which it is, and unknown with the build known.
    for (const [person, alone] of [
      [null, null],
      [null, 'c1'],
      [at(80, { character: null }), null],
      [at(80), null]
    ] as const) {
      who = person
      withoutBuild = alone
      expect(await filter()).toMatchObject({ todo: null, trouble: null })
    }
  }
  expect([written - wrote, notices - told]).toEqual([0, 0])
  // Without the level what the build asks for is another, and the step is the same.
  who = at(null, { character: null })
  expect(await filter()).toMatchObject({ cleaning: { step: 4 } })
  expect(await hides()).toBeGreaterThan(0)
})

it('somebody new of the same class has all in sight, with the same build or while it is asked', async () => {
  await begin(at(80))
  await desk.clean({ accept: 4 })
  await desk.seen('filter')
  const lean = await ours()
  for (const [person, alone] of [
    [at(2, { character: 'c2' }), null],
    [at(null, { character: 'c3' }), null],
    [null, 'c4']
  ] as const) {
    const [wrote, told] = [written, notices]
    who = person
    withoutBuild = alone
    await filter()
    expect(await filter()).toMatchObject({ todo: 'reload', todoAbout: 'character' })
    expect(await hides()).toBe(0)
    expect([written - wrote, notices - told]).toEqual([1, 1])
    await desk.seen('filter')
    who = at(80)
    withoutBuild = null
    expect((await filter()).cleaning.step).toBe(4)
    expect(await ours()).toBe(lean)
    await desk.seen('filter')
  }
})

it('goes up the family of the filter one at a time, and reads the files only', async () => {
  await personalUse(0)
  await begin(at(80))
  const before = await Promise.all(FAMILY_NAMES.map((name) => readFile(inGame(`${name}.filter`))))
  expect(await ours()).toContain(familyFile(0))
  await desk.clean({ accept: 4 })
  const steps = JSON.parse(await readFile(path.join(app, FILTER_STEPS_FILE), 'utf8'))
  expect(steps.of.c1).toMatchObject({ step: 4, raise: 1 })
  expect(await ours()).not.toContain(familyFile(0))
  expect((await filter()).base).toBe(`${FAMILY_NAMES[0]}.filter`)
  await desk.clean({ tooMuch: true })
  expect(await ours()).toContain(familyFile(0))
  expect(await Promise.all(FAMILY_NAMES.map((name) => readFile(inGame(`${name}.filter`))))).toEqual(
    before
  )
})

it('leaves the filter of who already picked a strict one, and adds only its own cuts', async () => {
  await personalUse(5)
  await begin(at(80))
  await desk.clean({ accept: 4 })
  expect(await ours()).toContain(familyFile(5))
  expect(await hides()).toBeGreaterThan(20)
})

it('changes nothing and tells when the filter under it is gone, and still goes back', async () => {
  await personalUse(0)
  await begin(at(80))
  const first = await ours()
  await rm(inGame(`${FAMILY_NAMES[0]}.filter`))
  await desk.clean({ accept: 4 })
  expect(await filter()).toMatchObject({ trouble: 'base-gone', cleaning: { step: 0 } })
  expect(await ours()).toBe(first)

  await writeFile(inGame(`${FAMILY_NAMES[0]}.filter`), familyFile(0))
  await filter()
  await desk.clean({ accept: 4 })
  expect(await ours()).not.toBe(first)
  expect(await readFile(path.join(app, FILTER_BEFORE_FILE), 'utf8')).toBe(first)
  await rm(inGame(`${FAMILY_NAMES[1]}.filter`))
  const raised = await ours()
  expect((await filter()).trouble).toBe('base-gone')
  expect(await ours()).toBe(raised)
  await rm(inGame(`${FAMILY_NAMES[0]}.filter`))
  await desk.ask(() => 'before', AI)
  expect(await ours()).toBe(first)
})

it('leaves a file changed by hand alone, and takes all of its own when turned off', async () => {
  await begin(at(80))
  await desk.clean({ accept: 4 })
  const edited = `${await ours()}Show\n`
  await writeFile(inGame(OURS), edited)
  await desk.clean({ tooMuch: true })
  expect(await filter()).toMatchObject({ trouble: 'taken', cleaning: { step: 4 } })
  expect(await ours()).toBe(edited)
  await rm(inGame(OURS))
  await filter()
  await desk.setFilter(false)
  expect(await readdir(game)).toEqual([])
  expect((await readdir(app)).filter((name) => /filter/.test(name))).toEqual([])
  await desk.setFilter(true)
  expect((await filter()).cleaning.step).toBe(0)
})

it('cleans by itself only for who asked for it', async () => {
  await begin(at(33))
  await desk.clean({ byItself: true })
  expect(await filter()).toMatchObject({ todoAbout: 'cleaner', cleaning: { step: 1 } })
  await desk.clean({ tooMuch: true })
  expect((await filter()).cleaning.step).toBe(0)
  who = at(55)
  expect((await filter()).cleaning.step).toBe(2)
})

it('what the AI asks for waits for the person, unless it goes at once', async () => {
  await begin(at(80))
  const wish = { step: 2, keep: ['Belts'] } as const
  expect(await desk.ask(() => wish, null)).toBe('waiting')
  expect((await filter()).cleaning).toMatchObject({ step: 0, suggested: null, asked: wish })
  expect(await hides()).toBe(0)
  await desk.clean({ asked: false })
  expect((await filter()).cleaning).toMatchObject({ step: 0, asked: null })
  expect(await desk.ask(() => wish, AI)).toBe('done')
  expect((await filter()).cleaning).toMatchObject({ step: 2, keep: ['Belts'], asked: null })
  expect(await desk.ask(() => wish, AI)).toBe('nothing')
  // What was ordered stays at every step, and goes only by the person's hand.
  await desk.clean({ step: 5 })
  expect(await ours()).toMatch(/Show\r\n {4}Class == "Belts"\r\n/)
  expect(await ours()).not.toMatch(/Hide\r\n {4}Class == "Belts"/)
  await desk.clean({ mayHide: 'Belts' })
  expect(await ours()).toMatch(/Hide\r\n {4}Class == "Belts"/)
  expect(await desk.ask(() => 'before', AI)).toBe('done')
  expect((await filter()).cleaning.keep).toEqual(['Belts'])
})

it('undoes what the AI changed at once, only while it is the last change', async () => {
  await begin(at(80))
  await desk.clean({ step: 2 })
  const mine = await ours()
  await desk.ask(() => ({ step: 4, keep: ['Rings'] }), AI)
  expect(await ours()).not.toBe(mine)
  // Also after the app was closed.
  desk = open()
  expect((await filter()).cleaning).toMatchObject({ step: 4, byAi: { id: AI, isUndone: false } })
  await desk.clean({ undo: AI_AFTER })
  expect((await filter()).cleaning.step).toBe(4)
  await desk.clean({ undo: AI })
  expect((await filter()).cleaning).toMatchObject({
    step: 2,
    keep: [],
    byAi: { id: AI, isUndone: true }
  })
  expect(await ours()).toBe(mine)
  await desk.clean({ undo: AI })
  expect((await filter()).cleaning.step).toBe(2)
  await desk.ask(() => ({ step: 3, keep: [] }), AI_AFTER)
  await desk.clean({ step: 5 })
  await desk.clean({ undo: AI_AFTER })
  expect((await filter()).cleaning.step).toBe(5)
})

it.each([
  ['0.5', '{"on":true,"base":"simple","todo":null,"vendors":true}', null],
  ['0.6', '{"on":true,"base":"simple","todo":null,"vendors":true,"turnedOff":false}', null],
  [
    'a damaged list of steps',
    '{"on":true,"base":"simple","vendors":true}',
    '{"of":{"c1":{"step":9'
  ],
  [
    'steps with nonsense',
    '{"on":true,"base":"simple","vendors":true}',
    '{"of":{"c1":{"step":7,"keep":["Rings; rm","Nothing"],"raise":-3,"asked":"x","before":4,"level":"a"}},"last":5}'
  ]
])(
  'goes on from the data of %s with all in sight and one suggestion',
  async (_name, choices, steps) => {
    await writeFile(path.join(app, SESSION_HELP_FILE), choices)
    if (steps) {
      await writeFile(path.join(app, FILTER_STEPS_FILE), steps)
    }
    who = at(80)
    desk = open()
    expect((await filter()).cleaning).toMatchObject({
      step: 0,
      keep: [],
      suggests: true,
      byItself: false
    })
    await desk.seen('filter')
    expect(await suggested()).toBe(4)
    expect(await hides()).toBe(0)
  }
)

it('a yes counts only for the character it was asked about', async () => {
  await begin(at(80))
  expect(await suggested()).toBe(4)
  who = at(3, { character: 'c2', buildKey: 'other/b1/0' })
  await desk.clean({ accept: 4 })
  expect((await filter()).cleaning.step).toBe(0)
  who = at(80)
  await filter()
  await desk.ask(() => ({ step: 5, keep: [] }), null)
  who = at(3, { character: 'c2', buildKey: 'other/b1/0' })
  await desk.clean({ asked: true })
  expect((await filter()).cleaning.step).toBe(0)
  expect(await hides()).toBe(0)
})

it('never goes back to the file of another character', async () => {
  await personalUse(0)
  await begin(at(80))
  await desk.clean({ step: 1 })
  who = at(90, { character: 'c2', buildKey: 'other/b1/0' })
  await desk.clean({ step: 4 })
  await desk.clean({ step: 5 })
  who = at(80)
  await filter()
  const mine = await ours()
  await rm(inGame(`${FAMILY_NAMES[0]}.filter`))
  await desk.ask(() => 'before', AI)
  expect(await filter()).toMatchObject({ trouble: 'base-gone', cleaning: { step: 1 } })
  expect(await ours()).toBe(mine)
})

it('takes from the window only one known change', () => {
  expect(readCleaningChange({ accept: 3 })).toEqual({ accept: 3 })
  expect(readCleaningChange({ mayHide: 'Belts' })).toEqual({ mayHide: 'Belts' })
  for (const wrong of [
    null,
    'accept',
    {},
    { accept: 6 },
    { step: '2' },
    { step: 1, keep: [] },
    { mayHide: 'Belts"\r\nHide' },
    { toString: true }
  ]) {
    expect(readCleaningChange(wrong)).toBeNull()
  }
})
