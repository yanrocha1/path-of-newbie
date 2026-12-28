import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { LiveMap } from '../../../shared/poe2/live'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { PRETEND_POINTS } from './live-pretend.test-support'
import { stampOf } from './log-overlap'

let folder: string
let log: string
let start: number
let text: string
let desk: LiveDesk

const FILE = 'poe2-last-maps.json'
const INFO = '1234567 3ef2336a [INFO Client 4242]'

/** Writes in the log what came some minutes after the beginning. */
const at = (minute: number, line: string): void => {
  text += `${stampOf(new Date(start + minute * 60_000))} ${line}\r\n`
}
const area = (minute: number, code: string, level = 79, seed = 111): void =>
  at(
    minute,
    `1234567 2caa1afc [DEBUG Client 4242] Generating level ${level} area "${code}" with seed ${seed}`
  )
const said = (minute: number, line: string): void => at(minute, `${INFO} ${line}`)

const open = (): LiveDesk =>
  createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    isGameOpen: async () => true,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
async function maps(): Promise<readonly LiveMap[] | undefined> {
  await writeFile(log, text)
  await desk.start()
  await desk.look(true)
  return desk.state().maps
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-maps-'))
  log = path.join(folder, 'Client.txt')
  start = Date.now() - 3 * 60 * 60_000
  text = ''
  at(0, '***** LOG FILE OPENING *****')
  said(0, 'Async connecting to pretend.example:20481')
  said(1, ': Ana (Lich) is now level 80')
  said(1, 'Successfully allocated passive skill id: w1, name: Pretend')
  desk = open()
})
afterEach(async () => {
  await desk.setOn(false)
  await rm(folder, { recursive: true, force: true })
})

it('counts the way back by the portal as the same map, and neither the hideout nor the town', async () => {
  area(10, 'MapPretend')
  said(12, ': Ana has been slain.')
  area(14, 'HideoutPretend', 65)
  area(20, 'MapPretend')
  said(21, ': Ana has been slain.')
  area(23, 'G_Endgame_Town', 65)
  area(30, 'MapPretend', 79, 222)
  area(35, 'HideoutPretend', 65)
  expect(await maps()).toEqual([
    { level: 79, minutes: 5, deaths: 0 },
    { level: 79, minutes: 7, deaths: 2 }
  ])
})

it('tells nothing of the map they are in, nor of the campaign', async () => {
  area(5, 'G6_1', 63)
  area(8, 'G6_town', 64)
  expect(await maps()).toBeUndefined()
  area(10, 'MapPretend')
  expect(await maps()).toBeUndefined()
  area(14, 'HideoutPretend', 65)
  expect(await maps()).toEqual([{ level: 79, minutes: 4, deaths: 0 }])
})

it('counts no death of a friend, nor one that somebody writes in the chat', async () => {
  area(10, 'MapPretend')
  said(11, ': Rui has been slain.')
  for (const who of ['Rui: ', '#Rui: ', '%Rui: ', '@From Rui: ', '@De Rui: ', '&Rui: ']) {
    said(12, `${who}: Ana has been slain.`)
    said(12, `${who}Generating level 80 area "MapOther" with seed 5`)
  }
  area(16, 'HideoutPretend', 65)
  expect(await maps()).toEqual([{ level: 79, minutes: 6, deaths: 0 }])
  expect(await readFile(path.join(folder, FILE), 'utf8')).not.toMatch(/Rui|Ana|slain/)
})

it('counts the deaths of a game in Portuguese', async () => {
  text = text.replace('Ana (Lich) is now level', 'Ana (Lich) chegou ao nível')
  area(10, 'MapPretend')
  said(12, ': Ana morreu.')
  area(16, 'HideoutPretend', 65)
  expect(await maps()).toEqual([{ level: 79, minutes: 6, deaths: 1 }])
})

it('does not say how many deaths when nobody told who the person is', async () => {
  text = ''
  said(1, 'Successfully allocated passive skill id: w5, name: Pretend')
  area(10, 'MapPretend')
  said(12, ': Ana has been slain.')
  area(16, 'HideoutPretend', 65)
  expect(await maps()).toEqual([{ level: 79, minutes: 6, deaths: null }])
})

it('ends the map where the game stopped writing, and goes on with it after a restart of the app', async () => {
  area(10, 'MapPretend')
  await maps()
  await desk.look()
  desk = open()
  said(17, 'Pretend line')
  at(60, '***** LOG FILE OPENING *****')
  said(61, 'Async connecting to pretend.example:20481')
  expect(await maps()).toEqual([{ level: 79, minutes: 7, deaths: 0 }])
})

it('keeps the maps of each character apart', async () => {
  area(10, 'MapPretend')
  area(16, 'HideoutPretend', 65)
  await maps()
  said(20, 'Async connecting to pretend.example:20481')
  said(21, ': Bia (Monk) is now level 2')
  said(21, 'Successfully allocated passive skill id: m1, name: Pretend')
  area(30, 'MapPretend', 80, 333)
  said(31, ': Bia has been slain.')
  area(32, 'HideoutPretend', 65)
  expect(await maps()).toEqual([{ level: 80, minutes: 2, deaths: 1 }])
  const [, other] = desk.state().characters
  await desk.answer({ question: null, option: other!.id })
  expect(desk.state().maps).toEqual([{ level: 79, minutes: 6, deaths: 0 }])
})

it('counts nothing twice when the log is read again, and never writes down when they died', async () => {
  area(10, 'MapPretend')
  said(12, ': Ana has been slain.')
  await maps()
  const died = stampOf(new Date(start + 12 * 60_000))
  const file = path.join(folder, FILE)
  expect(await readFile(file, 'utf8')).not.toContain(died)
  // Only the maps are left: the app reads the whole log once more.
  const kept = await readFile(file)
  await desk.setOn(false)
  await desk.setOn(true)
  await writeFile(file, kept)
  desk = open()
  for (const one of await readdir(folder)) {
    if (one !== FILE && one !== 'Client.txt') {
      await rm(path.join(folder, one), { recursive: true })
    }
  }
  await desk.setOn(true)
  area(14, 'HideoutPretend', 65)
  expect(await maps()).toEqual([{ level: 79, minutes: 4, deaths: 1 }])
})

it('keeps no more than a few, forgets them when asked, and begins anew from a spoiled file', async () => {
  for (let n = 0; n < 40; n += 1) {
    area(10 + n * 2, 'MapPretend', 79, 1000 + n)
    area(11 + n * 2, 'HideoutPretend', 65)
  }
  expect(await maps()).toHaveLength(5)
  expect(JSON.parse(await readFile(path.join(folder, FILE), 'utf8')).runs).toHaveLength(30)
  expect(await desk.forgetSession()).toBe(true)
  expect(await maps()).toBeUndefined()
  await writeFile(path.join(folder, FILE), '{"version":1,"runs":[{"id":3}]}')
  desk = open()
  expect(await maps()).toBeUndefined()
  await desk.setOn(false)
  expect(await readdir(folder)).not.toContain(FILE)
})
