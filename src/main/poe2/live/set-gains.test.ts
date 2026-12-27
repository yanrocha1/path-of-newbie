import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { LIVE_FILE } from '../saved-data/saved-files'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { gainsIn } from './set-gains'

/** How many places each set has is a fact only while the log told that character from its beginning. */
let folder: string
let log: string
let desks: LiveDesk[]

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
