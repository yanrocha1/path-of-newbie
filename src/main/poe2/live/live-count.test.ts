import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { loadPassivePoints } from './passive-points'

/** What the game says after the person's own number counts on top of it, and that number never takes
 *  away a point that was read. */
let folder: string
let log: string
let desks: LiveDesk[]

function open(points = PRETEND_POINTS): LiveDesk {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => points,
    changed: () => {}
  })
  desks.push(desk)
  return desk
}
/** A log that goes on as if each piece were written now or that many minutes from now. */
const stamp = (minutes: number): string => {
  const time = new Date(Date.now() + minutes * 60_000)
  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' ')
}
const early = () => pretendLog(stamp(-60)).opened().level('Ana', 'Witch', 2).take('w1', 'w2')
const reads = async (desk: LiveDesk, text: string): Promise<void> => {
  await appendFile(log, text)
  await desk.look()
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-count-'))
  log = path.join(folder, 'Client.txt')
  desks = []
  await writeFile(log, early().text())
})
afterEach(async () => {
  // They share the folder, so one after the other.
  for (const desk of desks) {
    await desk.setOn(false)
  }
  await rm(folder, { recursive: true, force: true })
})

async function followed(): Promise<LiveDesk> {
  const desk = open()
  await desk.setOn(true)
  await desk.look()
  expect(desk.state().character?.taken).toEqual([101, 102])
  expect(desk.state().character).not.toHaveProperty('said')
  return desk
}

it('counts what the game says later on top of the number, and keeps every point read', async () => {
  const desk = await followed()
  await desk.correct(5)
  expect(desk.state().character).toMatchObject({ said: 5, taken: [101, 102] })
  await reads(desk, pretendLog(stamp(1)).take('w3', 'w4').giveBack('w4').text())
  expect(desk.state().character).toMatchObject({ said: 6, taken: [101, 102, 103] })

  // Fewer than were read: the number is the person's, and the points stay.
  await desk.correct(1)
  expect(desk.state().character).toMatchObject({ said: 1, taken: [101, 102, 103] })
  await desk.correct(null)
  expect(desk.state().character).not.toHaveProperty('said')
})

it('does not count twice what the person already counted, when it is only read later', async () => {
  const desk = await followed()
  await desk.correct(4)
  await reads(desk, pretendLog(stamp(-30)).take('w3').text())
  expect(desk.state().character).toMatchObject({ said: 4, taken: [101, 102, 103] })
  // Now the log alone explains the number.
  await reads(desk, pretendLog(stamp(-20)).take('w4').text())
  expect(desk.state().character?.taken).toEqual([101, 102, 103, 104])
  expect(desk.state().character).not.toHaveProperty('said')
})

it('leaves the points of the ascendancy, and an attribute changed, out of the count', async () => {
  const desk = await followed()
  await desk.correct(5)
  const lines = pretendLog(stamp(1)).take('w3').giveBack('w3').take('w3')
  await reads(desk, lines.take('AscendancyWitch3Small1').text())
  expect(desk.state().character?.said).toBe(6)
})

it('keeps the number for the next opening, for that character only', async () => {
  const first = await followed()
  await first.correct(5)
  const desk = open()
  await desk.start()
  await vi.waitFor(() => expect(desk.state().character?.said).toBe(5))
  await reads(desk, pretendLog(stamp(1)).entered().level('Bia', 'Monk', 2).take('m1').text())
  expect(desk.state()).toMatchObject({ className: 'monk', character: { taken: [201] } })
  expect(desk.state().character).not.toHaveProperty('said')
})

it('goes on counting after the clock of the PC is put back', async () => {
  const desk = await followed()
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3 * 3_600_000 })
  await desk.correct(5)
  vi.useRealTimers()
  await desk.look()
  await reads(desk, pretendLog(stamp(1)).take('w3').text())
  expect(desk.state().character?.said).toBe(6)
})

it('does not call sure more points than any character of that level can have', async () => {
  const points = await loadPassivePoints(path.resolve('resources/pob-engine/pob'))
  const start = points.startOf.get('witch')!
  const walk = new Set([start])
  for (const id of walk) {
    for (const near of points.byId.get(id)!.near) {
      const { ascendancy, isAscendancyStart } = points.byId.get(near)!
      if (walk.size <= 60 && !ascendancy && !isAscendancyStart && !isStart(near)) {
        walk.add(near)
      }
    }
  }
  function isStart(id: number): boolean {
    return [...points.startOf.values()].includes(id)
  }
  const logIdOf = new Map([...points.byLogId].map(([logId, { id }]) => [id, logId]))
  const told = (level: number): string => {
    const lines = pretendLog(stamp(-60)).opened()
    for (let at = 2; at <= level; at += 1) {
      lines.level('Ana', 'Witch', at)
    }
    return lines.take(...[...walk].slice(1).map((id) => logIdOf.get(id)!)).text()
  }
  await writeFile(log, told(5))
  const desk = open(points)
  await desk.setOn(true)
  await vi.waitFor(() => expect(desk.state()).toMatchObject({ missing: 'middle' }))
  await desk.setOn(false)
  await writeFile(log, told(20))
  await desk.setOn(true)
  await vi.waitFor(() => expect(desk.state().character?.level).toBe(20))
  expect(desk.state().missing).toBeNull()
})

it('keeps a number said before the game told of anybody, for who comes without their first points', async () => {
  await writeFile(log, pretendLog(stamp(-60)).opened().text())
  const desk = open()
  await desk.setOn(true)
  await desk.look()
  await desk.correct(7)
  expect(desk.state().character).toBeNull()
  await reads(desk, pretendLog(stamp(1)).level('Ana', 'Witch', 8).take('w5').text())
  expect(desk.state()).toMatchObject({ missing: 'beginning', character: { said: 8 } })
  await desk.correct(null)
  expect(desk.state().character).not.toHaveProperty('said')
})

it('lets go of that number when the game tells every point', async () => {
  await writeFile(log, pretendLog(stamp(-60)).opened().text())
  const desk = open()
  await desk.setOn(true)
  await desk.look()
  await desk.correct(7)
  await reads(desk, pretendLog(stamp(1)).level('Ana', 'Witch', 2).take('w1').text())
  expect(desk.state()).toMatchObject({ missing: null, character: { taken: [101] } })
  expect(desk.state().character).not.toHaveProperty('said')
  // Nor does it wait for the next one.
  await reads(desk, pretendLog(stamp(2)).entered().level('Bia', 'Monk', 40).take('m5').text())
  expect(desk.state().character).not.toHaveProperty('said')
})
