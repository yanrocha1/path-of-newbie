import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NOBODY, type GameOfGuide, type LevelingPerson } from '../../../shared/poe2/leveling'
import type { BuildPlace } from '../build/kept-shelf'
import { NO_OWNER, ownerOf, type CampaignOwner } from './campaign-answers'
import { levelingDesk } from './leveling-desk'
import { levelingFiles } from './leveling-files'
import { pretendGuide } from './leveling-pretend.test-support'

let root: string
let place: BuildPlace
let owner: CampaignOwner
let person: LevelingPerson
const at = (id: string, way = ''): BuildPlace => {
  const ownFolder = path.join(root, id)
  return {
    saved: pretendGuide([{ title: 'Endgame', nodes: [], gems: [] }], 90) as BuildPlace['saved'],
    id,
    path: way,
    folder: way ? path.join(ownFolder, 'poe2-paths', way) : ownFolder,
    ownFolder
  }
}
/** As the app opened anew, which knows only what is on the disk. */
const open = () =>
  levelingDesk({
    root,
    place: async () => place,
    files: levelingFiles(),
    game: async () => ({
      gems: { usableFrom: () => null, mostAt: () => null } as unknown as GameOfGuide['gems'],
      baseLevel: () => null,
      isFree: () => false
    }),
    person: async () => person,
    owner: async () => owner,
    changed: () => {}
  })
const stateOf = async (id: string) =>
  (await open().get())?.acts.flatMap(({ steps }) => steps).find((step) => step.id === id)?.state

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-leveling-'))
  place = at('one')
  owner = NO_OWNER
  person = NOBODY
})
afterEach(() => rm(root, { recursive: true, force: true }))

it('has each mark on the disk before it answers, of its build and of every path of it', async () => {
  const desk = open()
  const marked = await Promise.all([
    desk.mark('bonus/a1-frio', true),
    desk.mark('ascendancy/2', true),
    desk.mark('bonus/of-nothing', true)
  ])
  expect(marked).toEqual([true, true, false])
  place = at('one', 'other-way')
  expect([await stateOf('bonus/a1-frio'), await stateOf('ascendancy/2')]).toEqual(['done', 'done'])
  place = at('two')
  expect(await stateOf('bonus/a1-frio')).not.toBe('done')
})

it('starts another character in the same build with nothing of the one before marked', async () => {
  owner = { character: 'lich', build: 'one', broughtAt: null }
  person = { ...NOBODY, level: 67 }
  await open().mark('bonus/a5-spirit', true)
  await open().tookAll(true)
  owner = { ...owner, character: 'monk' }
  person = { ...NOBODY, level: 12 }
  expect(await stateOf('bonus/a5-spirit')).toBe('later')
  await open().mark('bonus/a1-frio', true)
  const folder = path.join(root, 'newer')
  await open().carryMarks(place.ownFolder, { build: place.saved.build, folder })
  place = at('newer')
  owner = { ...owner, character: 'lich' }
  person = { ...NOBODY, level: 67 }
  expect(await stateOf('bonus/a5-spirit')).toBe('done')
})

it('gives the marks of an older version to who got further, on the disk', async () => {
  await mkdir(place.ownFolder, { recursive: true })
  const file = path.join(place.ownFolder, 'poe2-leveling.json')
  await writeFile(file, '{"version":1,"steps":{"bonus/a1-frio":true},"options":{}}')
  const lich = { whose: 'lich', level: 67 }
  owner = { character: 'monk', build: 'one', broughtAt: null, rival: lich }
  person = { ...NOBODY, level: 12 }
  await open().nameMarks()
  expect(await stateOf('bonus/a1-frio')).not.toBe('done')
  // Further than the other one later, and still not theirs.
  person = { ...NOBODY, level: 70 }
  await open().nameMarks()
  expect(await stateOf('bonus/a1-frio')).not.toBe('done')
  owner = { ...owner, character: 'lich', rival: { whose: 'monk', level: 70 } }
  person = { ...NOBODY, level: 67 }
  expect(await stateOf('bonus/a1-frio')).toBe('done')
})

it('never writes over marks that did not open', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await mkdir(place.ownFolder, { recursive: true })
  const file = path.join(place.ownFolder, 'poe2-leveling.json')
  await writeFile(file, '{"version":2,"steps":{}}')
  await expect(open().mark('bonus/a1-frio', true)).rejects.toThrow()
  expect(await readFile(file, 'utf8')).toBe('{"version":2,"steps":{}}')
  expect(await open().get()).not.toBeNull()
})

const FINISHED = { character: 'lich', build: 'old', broughtAt: '2026-11-01T00:00:00.000Z' }
const answers = async (answer: 'done' | 'not-yet', whose?: string | null) => {
  const now = await open().said()
  return open().say(answer, whose === undefined ? now.whose : whose)
}
const saidNow = async () => (await open().said()).answer

it('remembers what the person said of the campaign as soon as it is said', async () => {
  owner = FINISHED
  expect(await open().said()).toMatchObject({ answer: null, isNew: true })
  expect(await answers('done')).toBe(true)
  expect(await open().said()).toMatchObject({ answer: 'done', isNew: false })
  expect((await open().get())?.over).toEqual({ is: true, from: 'person' })
})

it('asks each character of its own end, and still knows the one of who went before', async () => {
  owner = FINISHED
  person = { ...NOBODY, level: 65 }
  await answers('done')
  const lich = (await open().said()).whose
  // The new guide, before the game told anything of who plays it, and then after.
  owner = { character: null, build: 'new', broughtAt: '2026-12-25T00:00:00.000Z' }
  person = NOBODY
  expect(await saidNow()).toBeNull()
  owner = { ...owner, character: 'monk' }
  person = { ...NOBODY, level: 2 }
  expect(await saidNow()).toBeNull()
  // One given for who was there a moment ago is of nobody else.
  expect(await answers('done', lich)).toBe(false)
  await answers('not-yet')
  expect(await saidNow()).toBe('not-yet')
  // Back to the old build, while the game still shows the new character.
  owner = { ...FINISHED, character: null }
  person = NOBODY
  expect(await saidNow()).toBe('done')
  owner = FINISHED
  expect(await saidNow()).toBe('done')
})

it('knows the campaign is over while it asks which build the character plays', async () => {
  const build = { id: 'new', current: true, broughtAt: '2026-12-25T00:00:00.000Z' }
  const asking = (id: string, level: number, act: LevelingPerson['act'] = null) =>
    ownerOf(
      { who: { is: 'which-build', character: { id }, among: [build] }, kept: null } as never,
      [build] as never,
      { ...NOBODY, level, act }
    )
  owner = asking('lich', 92)
  expect(await saidNow()).toBe('done')
  owner = asking('lich', 66, 7)
  expect(await saidNow()).toBe('done')
  owner = asking('monk', 66)
  expect(await saidNow()).toBeNull()
  // What they say meanwhile is of this character, and of no other.
  owner = asking('lich', 92)
  expect(await answers('not-yet')).toBe(true)
  expect(await saidNow()).toBe('not-yet')
  owner = asking('witch', 92)
  expect(await saidNow()).toBe('done')
})

it('keeps the one answer of an older version for who may have given it', async () => {
  expect(await answers('done', null)).toBe(true)
  // Told again by a window that did not know: it goes over nothing.
  await answers('not-yet', null)
  owner = { ...FINISHED, character: null }
  expect(await saidNow()).toBe('done')
  owner = FINISHED
  person = { ...NOBODY, level: 62 }
  expect(await saidNow()).toBe('done')
  const other = { character: 'monk', build: 'old', broughtAt: FINISHED.broughtAt }
  owner = other
  person = { ...NOBODY, level: 1 }
  expect(await saidNow()).toBeNull()
  // The game shows this one still in the campaign, long after the first acts.
  person = { ...NOBODY, level: 55, act: 5, actNow: 5 }
  expect(await saidNow()).toBeNull()
  owner = { character: null, build: 'new', broughtAt: '2999-01-01T00:00:00.000Z' }
  person = NOBODY
  expect(await saidNow()).toBeNull()
})

it('keeps what the AI wrote in the path it was written for, over what the build has', async () => {
  const points = (take: number) => [{ key: `p${take}`, take, back: 0, level: 10, why: null }]
  await open().write(async (edits) => ({ ...edits, acts: { 1: { points: points(3) } } }))
  const seen = async () =>
    (await open().get())?.acts[0]?.steps.flatMap((step) =>
      step.kind === 'points' ? step.take : []
    )
  place = at('one', 'other-way')
  expect(await seen()).toEqual([3])
  await open().write(async (edits) => ({ ...edits, acts: { 1: { points: points(5) } } }))
  expect(await seen()).toEqual([5])
  place = at('one')
  expect(await seen()).toEqual([3])
})

it('gives a newer version of the build the marks whose step it still has, and the older keeps all', async () => {
  const nodes = { title: 'Endgame', nodes: [], gems: [] }
  await open().mark('bonus/a1-frio', true)
  const file = path.join(place.ownFolder, 'poe2-leveling.json')
  const old = JSON.parse(await readFile(file, 'utf8'))
  const [mark] = Object.values(old.steps)
  await writeFile(file, JSON.stringify({ ...old, steps: { ...old.steps, 'gem/left-out': mark } }))
  const before = await readFile(file, 'utf8')
  const folder = path.join(root, 'newer')
  await open().carryMarks(place.ownFolder, { build: pretendGuide([nodes], 91).build, folder })
  const carried = JSON.parse(await readFile(path.join(folder, 'poe2-leveling.json'), 'utf8'))
  expect(carried.steps).toEqual({ 'bonus/a1-frio': mark })
  expect(await readFile(file, 'utf8')).toBe(before)
})

it("changes between what the AI wrote and the app's own, and loses nothing", async () => {
  expect(await open().useOwn(true)).toBe(false)
  const points = [{ key: 'p', take: 9, back: 0, level: 10, why: null }]
  await open().write(async (edits) => ({ ...edits, acts: { 1: { points } } }))
  const file = path.join(place.ownFolder, 'poe2-leveling-ai.json')
  const before = await readFile(file, 'utf8')
  const seen = async () => {
    const plan = await open().get()
    const isThere = plan?.acts[0]?.steps.some((step) => step.kind === 'points' && step.take === 9)
    return [plan?.byAi, plan?.hasAi, isThere]
  }
  // From a path that shows what was written for the build.
  place = at('one', 'other-way')
  expect(await open().useOwn(true)).toBe(true)
  expect(await seen()).toEqual([false, true, false])
  expect(await open().useOwn(false)).toBe(true)
  expect(await seen()).toEqual([true, true, true])
  expect(await readFile(file, 'utf8')).toBe(before)
})

it('takes what the AI wrote to a newer version of the build', async () => {
  const points = [{ key: 'p', take: 9, back: 0, level: 10, why: null }]
  await open().write(async (edits) => ({ ...edits, acts: { 1: { points } } }))
  await open().mark('points/p', true)
  const newer = at('newer')
  await open().carryMarks(place.ownFolder, { build: newer.saved.build, folder: newer.folder })
  place = newer
  expect(await stateOf('points/p')).toBe('done')
  expect(await open().useOwn(true)).toBe(true)
  place = at('one')
  expect(await open().get()).toMatchObject({ byAi: true })
})
