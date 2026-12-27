import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { LIVE_TREE_VERSION } from './passive-points'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

/** What the person marks with a click and what the game writes are one count, and the game's word is
 *  the last one. */
let folder: string
let log: string
let desks: LiveDesk[]

function open(): LiveDesk {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
  desks.push(desk)
  return desk
}
const stamp = (minutes: number): string => {
  const time = new Date(Date.now() + minutes * 60_000)
  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' ')
}
const reads = async (desk: LiveDesk, text: string): Promise<void> => {
  await appendFile(log, text)
  await desk.look()
}
const shown = (desk: LiveDesk): string => desk.state().characters[0]!.id
const take = (desk: LiveDesk, ...points: number[]): Promise<void> =>
  desk.mark({ of: shown(desk), taken: true, points })
const drop = (desk: LiveDesk, ...points: number[]): Promise<void> =>
  desk.mark({ of: shown(desk), taken: false, points })
const taken = (desk: LiveDesk): readonly number[] =>
  [...(desk.state().character?.taken ?? [])].sort((a, b) => a - b)
/** The number the screens show. */
const count = (desk: LiveDesk): number =>
  desk.state().character?.said ??
  taken(desk).filter((id) => !PRETEND_POINTS.byId.get(id)?.ascendancy).length

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-marks-'))
  log = path.join(folder, 'Client.txt')
  desks = []
  await writeFile(
    log,
    pretendLog(stamp(-60))
      .opened()
      .level('Ana', 'Witch', 2)
      .take('w1')
      .level('Ana', 'Witch', 3)
      .take('w2')
      .level('Ana', 'Witch', 9)
      .text()
  )
})
afterEach(async () => {
  for (const desk of desks) {
    await desk.setOn(false)
  }
  await rm(folder, { recursive: true, force: true })
})

async function followed(): Promise<LiveDesk> {
  const desk = open()
  await desk.setOn(true)
  await desk.look()
  expect(taken(desk)).toEqual([101, 102])
  return desk
}

it('counts once a point marked here that the game writes down later', async () => {
  const desk = await followed()
  await take(desk, 103, 104)
  expect(taken(desk)).toEqual([101, 102, 103, 104])
  expect(desk.own()?.taken).toHaveLength(4)
  await reads(desk, pretendLog(stamp(1)).take('w3').text())
  expect(taken(desk)).toEqual([101, 102, 103, 104])
  // From then on it is the game's: given back there, it is gone here.
  await reads(desk, pretendLog(stamp(2)).giveBack('w3').text())
  expect(taken(desk)).toEqual([101, 102, 104])
  expect(desk.state().character).not.toHaveProperty('said')
})

it('believes the game when it tells of a point after the person took the mark away', async () => {
  const desk = await followed()
  await drop(desk, 102)
  expect(taken(desk)).toEqual([101])
  await desk.look()
  expect(taken(desk)).toEqual([101])
  await reads(desk, pretendLog(stamp(1)).giveBack('w2').take('w2').text())
  expect(taken(desk)).toEqual([101, 102])
  expect(desk.state().character).not.toHaveProperty('marked')
})

it('goes by what the game says last even when its line is from just before the click', async () => {
  const desk = await followed()
  await desk.correct(5)
  await take(desk, 103)
  expect(count(desk)).toBe(6)
  await reads(desk, pretendLog(stamp(-1)).take('w3').text())
  expect(taken(desk)).toEqual([101, 102, 103])
  expect(count(desk)).toBe(6)
})

it('takes the same mark twice as one, and lets a point be marked again', async () => {
  const desk = await followed()
  await desk.correct(4)
  await Promise.all([take(desk, 103), take(desk, 103)])
  expect(count(desk)).toBe(5)
  await Promise.all([drop(desk, 103), drop(desk, 103)])
  expect(count(desk)).toBe(4)
  await take(desk, 103)
  expect(count(desk)).toBe(5)
  expect(taken(desk)).toEqual([101, 102, 103])
})

it('never adds a click to a typed number twice, whoever comes first', async () => {
  const desk = await followed()
  await desk.correct(6)
  await take(desk, 103)
  await take(desk, 104)
  expect(count(desk)).toBe(8)
  // The game confirms one, takes one nobody marked, and gives back one marked here.
  await reads(desk, pretendLog(stamp(1)).take('w3').text())
  expect(count(desk)).toBe(8)
  await reads(desk, pretendLog(stamp(2)).take('w5').text())
  expect(count(desk)).toBe(9)
  await reads(desk, pretendLog(stamp(3)).take('w4').giveBack('w4').text())
  expect(count(desk)).toBe(8)
  // A click first and the number after: the number already has it.
  await take(desk, 106)
  await desk.correct(7)
  expect(count(desk)).toBe(7)
  await reads(desk, pretendLog(stamp(4)).take('w6').text())
  expect(count(desk)).toBe(7)
})

it('counts a point only supposed as gone when the person unmarks it', async () => {
  const desk = await followed()
  await desk.correct(5)
  await drop(desk, 104)
  expect(count(desk)).toBe(4)
  expect(taken(desk)).toEqual([101, 102])
  expect(desk.state().character?.marked?.dropped).toEqual([104])
})

it('lets go of the last marks when the person types fewer points than they make', async () => {
  const desk = await followed()
  await take(desk, 103)
  await take(desk, 104)
  await desk.correct(3)
  expect(taken(desk)).toEqual([101, 102, 103])
  expect(count(desk)).toBe(3)
})

it('leaves the points of the ascendancy out of the count, and keeps one ascendancy', async () => {
  const desk = await followed()
  await desk.correct(4)
  await take(desk, 401)
  expect(taken(desk)).toEqual([101, 102, 401])
  expect(count(desk)).toBe(4)
  await reads(desk, pretendLog(stamp(1)).take('AscendancyWitch1Small1').text())
  expect(taken(desk)).toEqual([101, 102, 402])
  expect(count(desk)).toBe(4)
})

it('keeps the marks for the next opening, each for its own character', async () => {
  const first = await followed()
  await take(first, 103)
  await drop(first, 102)
  await reads(first, pretendLog(stamp(1)).entered().level('Bia', 'Monk', 2).take('m1').text())
  expect(first.state().className).toBe('monk')
  expect(taken(first)).toEqual([201])
  const [monk, witch] = first.state().characters.map(({ id }) => id)
  // A click on what was on the screen a moment ago is not of who is there now.
  await first.mark({ of: witch!, taken: true, points: [104] })
  expect(taken(first)).toEqual([201])
  expect(monk).not.toBe(witch)

  const desk = open()
  await desk.start()
  await vi.waitFor(() => expect(desk.state().character?.level).toBe(2))
  await desk.answer({ question: null, option: witch! })
  expect(taken(desk)).toEqual([101, 103])
})

it('goes back to what was read alone, and keeps nothing once turned off', async () => {
  const desk = await followed()
  await take(desk, 103)
  await drop(desk, 101)
  await desk.correct(null)
  expect(taken(desk)).toEqual([101, 102])
  expect(desk.state().character).not.toHaveProperty('marked')

  await take(desk, 103)
  expect(await readFile(path.join(folder, 'poe2-live.json'), 'utf8')).toContain('"marks"')
  await desk.setOn(false)
  await desk.setOn(true)
  await desk.look()
  expect(taken(desk)).toEqual([101, 102])
})

it('loses the marks of every character when the person has what they said forgotten', async () => {
  const desk = await followed()
  await desk.correct(4)
  await take(desk, 103)
  const witch = shown(desk)
  await reads(desk, pretendLog(stamp(1)).entered().level('Bia', 'Monk', 2).take('m1').text())
  await take(desk, 202)
  expect(await desk.forgetSession()).toBe(true)
  expect(taken(desk)).toEqual([201])
  expect(await readFile(path.join(folder, 'poe2-live.json'), 'utf8')).not.toContain('"marks"')
  await desk.answer({ question: null, option: witch })
  expect(taken(desk)).toEqual([101, 102])
  expect(count(desk)).toBe(2)
})

it('undoes the last click whole, with the number it changed', async () => {
  const desk = await followed()
  await desk.correct(4)
  await take(desk, 103)
  await drop(desk, 101, 102, 103)
  expect(count(desk)).toBe(2)
  await desk.undoMark(shown(desk))
  expect(taken(desk)).toEqual([101, 102, 103])
  expect(count(desk)).toBe(5)
})

it('marks on top of a character whose first points the game did not tell', async () => {
  await writeFile(log, pretendLog(stamp(-60)).opened().level('Ana', 'Witch', 40).take('w5').text())
  const desk = open()
  await desk.setOn(true)
  await desk.look()
  desk.buildChanged({
    source: { kind: 'pob' },
    character: { className: 'Witch', ascendancy: null, level: 40 },
    sets: {
      activeTreeIndex: 0,
      trees: [
        {
          index: 0,
          treeVersion: LIVE_TREE_VERSION,
          nodes: [1, 101, 102, 103, 104, 105],
          weaponSet1Nodes: [],
          weaponSet2Nodes: []
        }
      ]
    }
  } as never)
  expect(desk.state().missing).toBe('beginning')
  expect(count(desk)).toBe(5)
  await take(desk, 106)
  expect(count(desk)).toBe(6)
  await drop(desk, 105)
  expect(count(desk)).toBe(5)
  expect(taken(desk)).toEqual([101, 102, 103, 104, 106])
})

it('keeps a point let go here that the game gives back in one set of weapons at a time', async () => {
  const desk = await followed()
  // One line for each set, and none says which.
  await reads(desk, pretendLog(stamp(1)).take('w2').text())
  await drop(desk, 102)
  expect(taken(desk)).toEqual([101])
  await reads(desk, pretendLog(stamp(2)).giveBack('w2').text())
  expect(taken(desk)).toEqual([101])
  await reads(desk, pretendLog(stamp(3)).giveBack('w2').text())
  expect(taken(desk)).toEqual([101])
  await reads(desk, pretendLog(stamp(4)).take('w2').text())
  expect(taken(desk)).toEqual([101, 102])
})

it('leaves the marks of a character alone while the person plays one the game told nothing of', async () => {
  const desk = await followed()
  await take(desk, 103)
  const witch = shown(desk)
  await desk.playing('build-of-nobody', [], 'used')
  expect(desk.state().character).toBeNull()
  await desk.correct(1)
  await desk.correct(null)
  await desk.answer({ question: null, option: witch })
  expect(taken(desk)).toEqual([101, 102, 103])
  expect(count(desk)).toBe(3)
})

it('keeps one ascendancy, the last one marked, while the game told of none', async () => {
  const desk = await followed()
  await take(desk, 401)
  await take(desk, 402)
  expect(taken(desk)).toEqual([101, 102, 402])
})

it('keeps an attribute point whose choice changes in the game, marked here or not', async () => {
  const desk = await followed()
  await take(desk, 103)
  // The game writes the change as given back, sometimes twice, and taken again.
  await reads(desk, pretendLog(stamp(1)).take('w3').giveBack('w3').giveBack('w3').take('w3').text())
  expect(taken(desk)).toEqual([101, 102, 103])
  expect(count(desk)).toBe(3)
})

it('goes along with the whole tree given back in the game', async () => {
  const desk = await followed()
  await take(desk, 103)
  await reads(desk, pretendLog(stamp(1)).take('w3').giveBack('w3', 'w2', 'w1').text())
  expect(taken(desk)).toEqual([])
  expect(count(desk)).toBe(0)
})
