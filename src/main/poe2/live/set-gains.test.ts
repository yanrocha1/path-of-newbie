import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { LIVE_FILE } from '../saved-data/saved-files'
import { createLiveDesk } from './live-desk'
import type { AtlasIds } from './atlas-lines'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { gainsIn } from './set-gains'

/** How many places each set has is a fact only while the log told that character from its beginning. */
let folder: string
let log: string
let desks: LiveDesk[]

async function open(ids: AtlasIds | null = null): Promise<LiveDesk> {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    loadAtlas: async () => ids,
    changed: () => {}
  })
  desks.push(desk)
  await desk.setOn(true)
  await desk.look()
  return desk
}
const places = (desk: LiveDesk): number | undefined => desk.state().character?.setPlaces
const from = (time: string) => pretendLog(`2026/12/01 ${time}`)
const ana = () =>
  from('10:00:00').opened().entered().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 3)
const readFrom = async (text: string): Promise<number | undefined> => {
  await writeFile(log, text)
  return places(await open())
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-gains-'))
  log = path.join(folder, 'Client.txt')
  desks = []
})
afterEach(async () => {
  for (const desk of desks) {
    await desk.setOn(false)
  }
  await rm(folder, { recursive: true, force: true })
})

it('reads only the sentence of the game, whole, and never what somebody writes', () => {
  const words = 'You have received 2 Weapon Set Passive Skill Points.'
  const text = from('10:00:00')
    .given(2)
    .said(`Fulana: ${words}`)
    .said(`#Fulana: ${words}`)
    .said(`@From Fulana: ${words}`)
    .said(`%Fulana: : ${words}`)
    .said(words)
    .said(`: ${words} Really`)
    .said(': You have received 2 Passive Skill Points.')
    .said(': You have received 99 Weapon Set Passive Skill Points.')
    .text()
  expect(gainsIn(text)).toEqual([{ at: '2026/12/01 10:00:02', sets: 2 }])
})

it('adds up what the campaign gave to who the log tells from the beginning', async () => {
  const text = ana().given(2).take('w2').given(2).level('Ana', 'Witch', 4).take('w3').text()
  expect(await readFrom(text)).toBe(4)
  const [desk] = desks
  await appendFile(log, from('11:00:00').given(2).take('w4').text())
  await desk!.look()
  expect(places(desk!)).toBe(6)
  // The same one after the app is opened again.
  expect(places(await open())).toBe(6)
})

it('keeps each character its own, and says nothing once it is not known whose they were', async () => {
  const two = ana().given(2).take('w2').text()
  const bia = from('12:00:00').opened().entered().level('Bia', 'Monk', 2).take('m1')
  expect(await readFrom(two + bia.given(4).level('Bia', 'Monk', 3).take('m2').text())).toBe(4)
  const nobody = from('13:00:00').opened().entered().given(2).text()
  const back = from('14:00:00').opened().entered().level('Bia', 'Monk', 4).take('m3').text()
  await appendFile(log, nobody + back)
  await desks[0]!.look()
  expect(desks[0]!.state().character?.level).toBe(4)
  expect(places(desks[0]!)).toBeUndefined()
})

it('only supposes with a log that was cut, or a game in another language', async () => {
  const cut = from('10:00:00').level('Ana', 'Witch', 30).take('w5').given(2).take('w6').text()
  expect(await readFrom(cut)).toBeUndefined()
  await rm(path.join(folder, LIVE_FILE))
  const other = ana().given(2).take('w2').levelInPortuguese('Ana', 'Bruxa', 4).take('w3').text()
  expect(await readFrom(other)).toBeUndefined()
})

it('reads the log once more for what 0.9.0 did not keep, and loses nothing of the rest', async () => {
  await writeFile(log, ana().given(2).take('w2').given(2).text())
  const desk = await open()
  const file = path.join(folder, LIVE_FILE)
  const { gains, ...old } = JSON.parse(await readFile(file, 'utf8'))
  expect(gains).toHaveLength(3)
  await writeFile(file, JSON.stringify(old))
  const again = await open()
  expect(again.state().character).toEqual(desk.state().character)
  expect(places(again)).toBe(4)
  expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ ...old, gains })
  // Its beginning is gone from the file by now: what was given there nobody can tell.
  await writeFile(file, JSON.stringify(old))
  await writeFile(
    log,
    from('15:00:00').opened().entered().level('Ana', 'Witch', 4).take('w3').text()
  )
  const later = await open()
  expect(later.state().character?.taken).toEqual([101, 102, 103])
  expect(places(later)).toBeUndefined()
})

it('opens a file of 0.9.0, which has neither the points of the sets nor those of the Atlas', async () => {
  const ids: AtlasIds = { version: '1', byLogId: new Map([['a1', { tree: 'main', point: 7 }]]) }
  const story = ana().given(2).take('w2')
  for (let level = 4; level <= 60; level += 1) {
    story.level('Ana', 'Witch', level)
  }
  await writeFile(log, story.take('a1').given(2).take('w3').text())
  const whole = await open(ids)
  await whole.mark({ of: whole.state().characters[0]!.id, taken: true, points: [104] })
  const file = path.join(folder, LIVE_FILE)
  const now = JSON.parse(await readFile(file, 'utf8'))
  const { gains, atlas, ...old } = now
  expect(gains).toHaveLength(3)
  expect(atlas.lines).toHaveLength(1)
  await writeFile(file, JSON.stringify(old))
  // The game went on while the older version was closed.
  await appendFile(log, from('11:00:00').given(2).giveBack('a1').take('w5').text())
  const again = await open(ids)
  expect(again.state().character).toMatchObject({ taken: [101, 102, 103, 105, 104], setPlaces: 6 })
  expect(again.state().atlas).toMatchObject([
    { point: 7, taken: true },
    { point: 7, taken: false }
  ])
  const after = JSON.parse(await readFile(file, 'utf8'))
  expect(after).toMatchObject({ marks: old.marks, salt: old.salt, answers: old.answers })
  expect(after.events.slice(0, old.events.length)).toEqual(old.events)
  expect(after.gains).toHaveLength(4)
  // Read once: opened again, nothing is counted twice.
  expect((await open(ids)).state().character?.setPlaces).toBe(6)
})

it('reads what an older file lacks, from 0.9.0 or from before the sets, as if it had read it all', async () => {
  const ids: AtlasIds = { version: '1', byLogId: new Map([['a1', { tree: 'main', point: 7 }]]) }
  const story = ana().area('G1_11', 10).points().take('w2').stored('FRAct1Complete')
  for (let level = 4; level <= 66; level += 1) {
    story.level('Ana', 'Witch', level)
  }
  const first = story.area('G2_1', 16).points().take('a1').take('w3').area('MapPretend', 66).text()
  const later = from('12:00:00').points().take('w4').area('G3_1', 40).take('a1').text()
  const file = path.join(folder, LIVE_FILE)
  const kept = async () => JSON.parse(await readFile(file, 'utf8'))
  await writeFile(log, first)
  await open(ids)
  const old = await kept()
  // Followed from the beginning by the app of now: what every other has to come to.
  await appendFile(log, later)
  const truth = (await open(ids)).state()
  const all = await kept()
  expect(truth.character).toMatchObject({ taken: [101, 102, 103, 104], setPlaces: 6 })
  expect(truth.campaign?.act).toBeGreaterThan(1)
  expect(truth.campaign?.rewards).toContain('a1-pontos-1')
  expect(truth.atlas?.length).toBeGreaterThan(0)
  expect(all.signs.list.length).toBeGreaterThan(3)
  for (const lacks of [['gains', 'atlas', 'signs'], ['gains'], ['signs', 'atlas'], []]) {
    const before = Object.fromEntries(Object.entries(old).filter(([key]) => !lacks.includes(key)))
    await writeFile(file, JSON.stringify(before))
    expect((await open(ids)).state(), `without ${lacks}`).toEqual(truth)
    expect(await kept(), `without ${lacks}`).toEqual(all)
    expect((await open(ids)).state(), `without ${lacks}, again`).toEqual(truth)
  }
})

it('counts twice what the game says twice in one second, and once what is read again', async () => {
  const lines = from('10:30:00').given(2).text().split('\r\n')
  const twice = lines.find((one) => one.includes('Weapon'))
  const text = `${ana().text()}${twice}\r\n${twice}\r\n${from('10:31:00').take('w2').text()}`
  expect(await readFrom(text)).toBe(4)
  // Another copy of the same log is read from its beginning.
  const file = path.join(folder, LIVE_FILE)
  const saved = JSON.parse(await readFile(file, 'utf8'))
  await writeFile(file, JSON.stringify({ ...saved, place: { ...saved.place, head: 'other' } }))
  expect(places(await open())).toBe(4)
})
