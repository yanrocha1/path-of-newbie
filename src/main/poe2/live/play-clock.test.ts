import type * as Files from 'node:fs/promises'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLiveDesk } from './live-desk'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import type { LogEvent } from './log-lines'
import { PlayClock } from './play-clock'
import type { Rebuilt } from './rebuilt'

/** The file of the clock is refused, as Windows does while another program reads it. */
const held = vi.hoisted(() => ({ is: false }))
vi.mock('node:fs/promises', async (load) => {
  const real = await load<typeof Files>()
  const readFile = async (...all: Parameters<typeof real.readFile>) => {
    if (held.is && String(all[0]).endsWith('poe2-play-time.json')) {
      throw Object.assign(new Error('held'), { code: 'EBUSY' })
    }
    return real.readFile(...all)
  }
  return { ...real, readFile }
})

const MINUTE = 60_000
let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-clock-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

const at = (hour: string, day = '01'): string => `2026/12/${day} ${hour}:00`
const date = (hour: string, day = '01'): Date => new Date(`2026-12-${day}T${hour}:00`)
const entered = (hour: string): LogEvent => ({ kind: 'entered', at: at(hour) })

const ana = (level: number, levelAt: string, more: Partial<Rebuilt> = {}): Rebuilt => ({
  characters: ['ana', 'rui'].map((key) => ({
    key,
    className: 'witch',
    level: key === 'ana' ? level : 5,
    taken: [],
    gone: [],
    moves: [],
    missing: null,
    at: levelAt
  })),
  current: 'ana',
  owner: { who: 'a', levelAt, isSure: true },
  now: null,
  isToldNow: true,
  opened: at('19:05'),
  doubt: null,
  people: new Set(),
  reached: new Map(),
  setsGiven: new Map(),
  usefulAreas: new Set(),
  atlas: [],
  lostPlaces: new Set(),
  owners: new Map(),
  ...more
})

/** Looks every 15 seconds, as long as the app is open. */
async function play(
  clock: PlayClock,
  from: Date,
  minutes: number,
  rebuilt: Rebuilt,
  isOpen = true
): Promise<Date> {
  let now = from
  for (let quarter = 0; quarter <= minutes * 4; quarter += 1) {
    now = new Date(from.getTime() + (quarter * MINUTE) / 4)
    await clock.look({ isOpen, writtenAt: null, tick: now.getTime() }, rebuilt, now)
  }
  return now
}

it('counts the level only while the game is open, and today from its first line', async () => {
  const clock = new PlayClock(folder)
  clock.hear([entered('19:05'), { kind: 'point', at: at('19:06'), id: 'w1', taken: true }])
  const witch = ana(12, at('19:20'))
  let now = await play(clock, date('19:30'), 8, witch)
  expect(clock.part(witch, now)).toEqual({ playTime: { level: 18, since: '19:05', isOpen: true } })
  now = await play(clock, now, 60, witch, false)
  expect(clock.part(witch, now)).toEqual({ playTime: { level: 18, since: '19:05', isOpen: false } })
  now = await play(clock, now, 2, witch)
  expect(clock.part(witch, now).playTime?.level).toBe(20)
  // A computer that slept did not play.
  now = await play(clock, new Date(now.getTime() + 40 * MINUTE), 1, witch)
  expect(clock.part(witch, now).playTime?.level).toBe(21)
  // The next level begins when the game told of it.
  const next = ana(13, at('20:42'))
  now = await play(clock, date('20:43'), 0, next)
  expect(clock.part(next, now).playTime?.level).toBe(1)
})

it('says nothing of a level it did not see begin, instead of zero', async () => {
  const clock = new PlayClock(folder)
  // It was reached before the game was last opened.
  const witch = ana(12, at('15:00'))
  const now = await play(clock, date('19:30'), 5, witch)
  expect(clock.part(witch, now).playTime).toEqual({ level: null, since: '19:30', isOpen: true })
  expect(clock.part(witch, date('00:01', '02'))).toEqual({})
})

it('goes on after the app was closed, and gives up when it cannot tell', async () => {
  const witch = ana(12, at('19:20'))
  const open = async (from: string, lines: readonly LogEvent[]) => {
    const clock = new PlayClock(folder)
    clock.hear(lines)
    const now = date(from)
    const rebuilt = ana(12, at('19:20'), { opened: lines.at(-1)?.at ?? at('19:05') })
    await clock.look({ isOpen: true, writtenAt: now.getTime(), tick: 0 }, rebuilt, now)
    return clock.part(rebuilt, now).playTime?.level
  }
  const first = new PlayClock(folder)
  await play(first, date('19:30'), 0, witch)
  // The same game went on without the app.
  expect(await open('19:40', [])).toBe(20)
  // It was closed, and opened again once.
  expect(await open('21:10', [entered('21:00'), entered('21:01')])).toBe(30)
  // Opened twice: when it was closed in between, nobody knows.
  expect(await open('23:00', [entered('21:30'), entered('22:30')])).toBeNull()
})

it('waits to know who is played before giving the time to anybody', async () => {
  const clock = new PlayClock(folder)
  const witch = ana(12, at('19:20'))
  await play(clock, date('19:20'), 10, witch)
  const unsure = ana(12, at('19:20'), { isToldNow: false })
  let now = await play(clock, date('19:30'), 5, unsure)
  expect(clock.part(unsure, now).playTime?.level).toBeNull()
  now = await play(clock, now, 0, witch)
  expect(clock.part(witch, now).playTime?.level).toBe(15)
})

it('forgets, and reads nothing from before out of the log again', async () => {
  const witch = ana(12, at('19:20'))
  const clock = new PlayClock(folder)
  await play(clock, date('19:30'), 2, witch)
  expect(await clock.forget(date('19:33'))).toBe(true)
  expect(clock.part(witch, date('19:33'))).toEqual({})
  expect(await readFile(path.join(folder, 'poe2-play-time.json'), 'utf8')).not.toContain('ana')

  const again = new PlayClock(folder)
  again.hear([entered('19:05')])
  const now = await play(again, date('19:34'), 1, witch)
  expect(again.part(witch, now).playTime).toEqual({ level: null, since: '19:34', isOpen: true })
  await again.erase()
  expect(await readdir(folder)).toEqual([])
})

it('begins anew from a spoiled file', async () => {
  await writeFile(path.join(folder, 'poe2-play-time.json'), '{"version":1,"levels":{"ana":3}}')
  const witch = ana(12, at('19:20'))
  const clock = new PlayClock(folder)
  const now = await play(clock, date('19:30'), 0, witch)
  expect(clock.part(witch, now).playTime?.level).toBe(10)
})

it('is told while the game is followed, and goes with the turning off and with the forgetting', async () => {
  const log = path.join(folder, 'Client.txt')
  await writeFile(log, pretendLog().opened().level('Ana', 'Witch', 2).take('w1').text())
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    isGameOpen: async () => true,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
  await desk.setOn(true)
  await desk.look()
  expect(desk.state().playTime).toMatchObject({ since: expect.any(String), isOpen: true })
  expect(await desk.forgetSession()).toBe(true)
  expect(desk.state()).not.toHaveProperty('playTime')
  await desk.look()
  expect(await readdir(folder)).toContain('poe2-play-time.json')
  await desk.setOn(false)
  expect(desk.state()).not.toHaveProperty('playTime')
  expect((await readdir(folder)).toSorted()).toEqual(['Client.txt', 'poe2-live-off.json'])
})

it('does not take a file held for a moment for an empty one', async () => {
  const witch = ana(12, at('19:20'))
  const first = new PlayClock(folder)
  await play(first, date('19:30'), 10, witch)
  const kept = await readFile(path.join(folder, 'poe2-play-time.json'), 'utf8')

  // The game says nothing of this level any more: only the file knows for how long.
  const later = ana(12, at('15:00'))
  const again = new PlayClock(folder)
  held.is = true
  const now = date('19:42')
  const open = { isOpen: true, writtenAt: now.getTime() }
  await again.look({ ...open, tick: 0 }, later, now)
  expect(again.part(later, now).playTime?.level ?? null).toBeNull()
  held.is = false
  expect(await readFile(path.join(folder, 'poe2-play-time.json'), 'utf8')).toBe(kept)
  await again.look({ ...open, tick: 1000 }, later, now)
  expect(again.part(later, now).playTime).toMatchObject({ level: 22, since: '19:30' })
}, 10_000)

it('never says that today began later than now, after the clock was set back', async () => {
  const clock = new PlayClock(folder)
  const witch = ana(12, at('19:20'))
  await play(clock, date('21:00'), 5, witch)
  const now = await play(clock, date('19:02'), 5, witch)
  expect(clock.part(witch, now).playTime?.since).toBe('19:02')
})
