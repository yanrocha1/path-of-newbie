import {
  appendFile,
  mkdir,
  mkdtemp,
  open as openFile,
  rm,
  utimes,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import * as tail from './log-tail'

vi.mock('./log-tail', async (load) => ({ ...(await load<object>()) }))

/** Every way the reading may stop without the person doing anything: each one is either mended by
 *  itself or said. */
let root: string
let desk: LiveDesk
/** Minutes the test says have gone by, on top of the real time. */
let later: number
let game: { log: string | null; isOpen: boolean | null }

const MINUTE = 60_000
const logIn = (folder: string): string => path.join(root, folder, 'logs', 'Client.txt')
/** After the next look, whatever the time a busy PC takes to get to it. */
const soon = async (check: () => void): Promise<void> => {
  await desk.look()
  check()
}
/** With nobody asking for the look: only its own timer. */
const byItself = (check: () => void) => vi.waitFor(check, { timeout: 25_000, interval: 25 })
const taken = (): readonly number[] | null | undefined => desk.state().character?.taken
const begun = (from?: string) =>
  pretendLog(from).opened().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 3).take('w2')

async function write(folder: string, text: string): Promise<string> {
  await mkdir(path.dirname(logIn(folder)), { recursive: true })
  await writeFile(logIn(folder), text)
  return logIn(folder)
}
const past = async (log: string, minutes: number): Promise<void> => {
  const at = new Date(Date.now() - minutes * MINUTE)
  await utimes(log, at, at)
}
/** Each look is a second after the other, and one long after would be a computer that slept. */
async function pass(minutes: number): Promise<void> {
  for (let quarter = 0; quarter < minutes * 4; quarter += 1) {
    later += MINUTE / 4
    await desk.look()
  }
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poe2-stopped-'))
  later = 0
  game = { log: null, isOpen: null }
  desk = createLiveDesk({
    folder: root,
    mayRead: () => true,
    findLog: async () => game.log,
    isGameOpen: async () => game.isOpen,
    now: () => performance.now() + later,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
})
afterEach(async () => {
  vi.useRealTimers()
  await desk.setOn(false)
  await rm(root, { recursive: true, force: true })
})

it('app opened before the game: says there is none, and follows as soon as there is', async () => {
  await desk.setOn(true)
  await soon(() => expect(desk.state().trouble).toBe('no-game'))
  game.log = await write('game', begun().text())
  await pass(0.5)
  expect(desk.state().trouble).toBeNull()
  expect(taken()).toEqual([101, 102])
})

it('no game found and none open: says nothing until the game is open and still not there', async () => {
  game.isOpen = false
  await desk.start()
  await pass(3)
  expect(desk.state()).toMatchObject({ on: true, trouble: null })
  game.isOpen = true
  await pass(2)
  expect(desk.state().trouble).toBe('no-game')
  game.log = await write('game', begun().text())
  await pass(0.5)
  expect(desk.state()).toMatchObject({ trouble: null, character: { level: 3 } })
})

it('game found as soon as it opens: no trouble is ever said', async () => {
  game.isOpen = false
  await desk.start()
  await pass(2)
  game.isOpen = true
  game.log = await write('game', begun().text())
  await pass(0.5)
  expect(desk.state()).toMatchObject({ trouble: null, character: { level: 3 } })
})

it('game already played for a while: what it wrote before is read too', async () => {
  game.log = await write('game', begun().take('w3').text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102, 103]))
})

it('game moved to another folder or played in another copy: goes there by itself', async () => {
  const lines = begun()
  game.log = await write('old', lines.text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  await past(logIn('old'), 30)
  const before = lines.text().length
  game.log = await write('new', lines.opened().take('w3').text().slice(before))
  await pass(2)
  expect(taken()).toEqual([101, 102, 103])
  expect(desk.state().trouble).toBeNull()
})

it('the folder the person chose stays, until another game is played after that', async () => {
  const lines = begun()
  const chosen = await write('chosen', lines.text())
  await past(chosen, 60)
  game.log = await write('other', pretendLog().opened().text())
  await past(game.log, 5)
  await desk.setOn(true)
  await soon(() => expect(desk.state().isReading).toBe(false))
  await desk.useLog(chosen)
  await pass(3)
  expect(taken()).toEqual([101, 102])
  const before = lines.text().length
  await appendFile(game.log, lines.take('w3').text().slice(before))
  // Those three minutes on the file too: Linux dates it a few milliseconds back, before the choice.
  await past(game.log, -3)
  await pass(2)
  expect(taken()).toEqual([101, 102, 103])
})

it('game in a folder nobody knows: the silence of the log it knows is said, and only that', async () => {
  const lines = begun()
  game.log = await write('old', lines.text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  game.isOpen = false
  await pass(30)
  expect(desk.state().trouble).toBeNull()
  game.isOpen = true
  await pass(10)
  expect(desk.state().trouble).toBeNull()
  await pass(5)
  expect(desk.state().trouble).toBe('silent')
  expect(taken()).toEqual([101, 102])
  const before = lines.text().length
  await appendFile(game.log, lines.take('w3').text().slice(before))
  await pass(0.5)
  expect(desk.state()).toMatchObject({ trouble: null, character: { taken: [101, 102, 103] } })
})

it('computer that slept: the time asleep is not silence of the game', async () => {
  game = { log: await write('game', begun().text()), isOpen: true }
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  await pass(8)
  later += 600 * MINUTE
  await pass(8)
  expect(desk.state().trouble).toBeNull()
})

it('log the game holds open: is read while it is written', async () => {
  const lines = begun()
  game.log = await write('game', lines.text())
  const held = await openFile(game.log, 'a')
  try {
    await desk.setOn(true)
    await soon(() => expect(taken()).toEqual([101, 102]))
    const before = lines.text().length
    await held.write(lines.take('w3').text().slice(before))
    await byItself(() => expect(taken()).toEqual([101, 102, 103]))
  } finally {
    await held.close()
  }
})

it('log that looks the same on the disk: is opened again anyway', async () => {
  const lines = begun().take('w3').text()
  const other = lines.replace(/id: w3/, 'id: v1')
  game.log = await write('game', lines)
  await past(game.log, 10)
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102, 103]))
  await writeFile(game.log, other)
  await past(game.log, 10)
  await pass(1)
  expect(taken()).toContain(301)
})

it('log another program locks: is said, keeps what was known, and mends itself', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const lines = begun()
  game.log = await write('game', lines.text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  const reads = vi
    .spyOn(tail, 'readNextLines')
    .mockRejectedValue(Object.assign(new Error('locked'), { code: 'EBUSY' }))
  const before = lines.text().length
  await appendFile(game.log, lines.take('w3').text().slice(before))
  await pass(1)
  expect(desk.state().trouble).toBe('unreadable')
  expect(taken()).toEqual([101, 102])
  reads.mockRestore()
  await pass(0.5)
  expect(desk.state()).toMatchObject({ trouble: null, character: { taken: [101, 102, 103] } })
  error.mockRestore()
})

it('log begun again with the clock put back: every line of it counts', async () => {
  game.log = await write('game', begun('2026/12/01 15:00:00').text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  await rm(game.log)
  await soon(() => expect(desk.state().trouble).toBe('no-game'))
  expect(taken()).toEqual([101, 102])
  await write('game', pretendLog('2026/12/01 14:00:00').opened().take('w3').text())
  await soon(() => expect(taken()).toEqual([101, 102, 103]))
  // And in the same file, an hour earlier once more.
  await appendFile(game.log, pretendLog('2026/12/01 13:00:00').take('w4').text())
  await soon(() => expect(taken()).toEqual([101, 102, 103, 104]))
})

it('second character: asks, and shows the other only when the person says so', async () => {
  const lines = begun().entered().level('Bia', 'Monk', 2)
  game.log = await write('game', lines.take('m1').text())
  await desk.setOn(true)
  await soon(() => expect(desk.state().className).toBe('monk'))
  const before = lines.text().length
  await appendFile(game.log, lines.entered().take('w3').text().slice(before))
  await soon(() => expect(desk.state().question?.isSwitch).toBe(true))
  expect(desk.state().className).toBe('monk')
  const { id, options } = desk.state().question!
  await desk.answer({ question: id, option: options[1]!.id })
  expect(desk.state()).toMatchObject({ className: 'witch', question: null })
  expect(taken()).toEqual([101, 102, 103])
})

it.each([
  ['a level in another language', ': Ana (Hexe) ist jetzt Stufe 4', ': Ana (Witch) is now level 5'],
  ['a level in another sentence', ': Ana (Witch) got to 4', ': Ana (Witch) is now level 5'],
  [
    'a point in another sentence',
    'Passive verteilt, id: w3, Name: Pretend',
    'Successfully allocated passive skill id: w4, name: Pretend'
  ]
])('%s: is said until one it knows comes', async (_what, odd, known) => {
  const lines = begun()
  game.log = await write('game', lines.text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  let before = lines.text().length
  await appendFile(game.log, lines.said(odd).text().slice(before))
  await soon(() => expect(desk.state().trouble).toBe('odd-words'))
  before = lines.text().length
  await appendFile(game.log, lines.said(known).text().slice(before))
  await soon(() => expect(desk.state().trouble).toBeNull())
})

it('another sentence of the game with a class and a number in it: is no alarm', async () => {
  game.log = await write('game', begun().said(': Ana (Witch) opened the gate 17').take('w3').text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102, 103]))
  expect(desk.state().trouble).toBeNull()
})

it('points of a tree the app does not have: a few in a row are said, the Atlas never', async () => {
  const lines = begun().take('atlas1', 'atlas2', 'atlas3', 'atlas4', 'x1')
  game.log = await write('game', lines.text())
  await desk.setOn(true)
  await soon(() => expect(taken()).toEqual([101, 102]))
  expect(desk.state().trouble).toBeNull()
  const before = lines.text().length
  await appendFile(game.log, lines.take('x2', 'x3').text().slice(before))
  await soon(() => expect(desk.state().trouble).toBe('odd-words'))
})
