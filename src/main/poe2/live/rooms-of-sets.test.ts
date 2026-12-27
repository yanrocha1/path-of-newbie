import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { LIVE_FILE } from '../saved-data/saved-files'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

/** What the person reads in the game of each set is of one character, and goes along with its log. */
let folder: string
let log: string
let desks: LiveDesk[]

const stamp = (minutes: number): string => {
  const time = new Date(Date.now() + minutes * 60_000)
  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' ')
}
async function open(): Promise<LiveDesk> {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
  desks.push(desk)
  await desk.setOn(true)
  await desk.look()
  return desk
}
const reads = async (desk: LiveDesk, text: string): Promise<void> => {
  await appendFile(log, text)
  await desk.look()
}
const shown = (desk: LiveDesk): string => desk.state().characters[0]!.id
const rooms = (desk: LiveDesk) => desk.state().character?.rooms

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-rooms-'))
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

it('keeps the number of a character and goes along with what the game writes after it', async () => {
  const desk = await open()
  await desk.sayRoom({ of: shown(desk), set: 2, open: 5 })
  expect(rooms(desk)).toEqual({ 2: { open: 5, put: [], back: [] } })
  await reads(desk, pretendLog(stamp(1)).take('w3').giveBack('w2').text())
  const after = { 2: { open: 5, put: [103], back: [102] } }
  expect(rooms(desk)).toEqual(after)
  // Marked by hand and still not told by the game, it counts the same.
  await desk.mark({ of: shown(desk), taken: true, points: [102, 104] })
  expect(rooms(desk)).toEqual({ 2: { open: 5, put: [103, 104], back: [] } })
  expect(rooms(await open())).toEqual({ 2: { open: 5, put: [103, 104], back: [] } })
})

it('does not count again a line from before the person looked', async () => {
  const desk = await open()
  await desk.sayRoom({ of: shown(desk), set: 1, open: 3 })
  await reads(desk, pretendLog(stamp(-5)).take('w3').text())
  expect(rooms(desk)).toEqual({ 1: { open: 3, put: [], back: [] } })
})

it('is of one character only, and goes when the person erases it or everything', async () => {
  const desk = await open()
  const ana = shown(desk)
  await desk.sayRoom({ of: ana, set: 1, open: 0 })
  await desk.sayRoom({ of: ana, set: 2, open: 5 })
  await desk.sayRoom({ of: ana, set: 1, open: null })
  expect(rooms(desk)).toEqual({ 2: { open: 5, put: [], back: [] } })
  await reads(desk, pretendLog(stamp(1)).level('Bia', 'Monk', 4).take('m1').text())
  expect(rooms(desk)).toBeUndefined()
  // Of who is not shown anymore it changes nothing.
  await desk.sayRoom({ of: ana, set: 2, open: 1 })
  expect(rooms(desk)).toBeUndefined()
  await reads(desk, pretendLog(stamp(2)).level('Ana', 'Witch', 10).text())
  expect(rooms(desk)).toEqual({ 2: { open: 5, put: [], back: [] } })
  await desk.forgetSession()
  expect(await readFile(path.join(folder, LIVE_FILE), 'utf8')).not.toContain('"rooms"')
})

it('opens a file of 0.9.0, or one with a spoiled number, without losing the rest', async () => {
  const desk = await open()
  await desk.mark({ of: shown(desk), taken: true, points: [103] })
  const file = path.join(folder, LIVE_FILE)
  const saved = JSON.parse(await readFile(file, 'utf8'))
  expect(saved).not.toHaveProperty('rooms')
  const before = desk.state().character
  expect(before?.taken).toEqual([101, 102, 103])
  expect((await open()).state().character).toEqual(before)
  const spoiled = { [shown(desk)]: { 1: { open: 'five' }, 3: 4 } }
  await writeFile(file, JSON.stringify({ ...saved, rooms: spoiled }))
  expect((await open()).state().character).toEqual(before)
})
