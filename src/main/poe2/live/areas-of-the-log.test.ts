import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

let folder: string
let log: string
const desks: LiveDesk[] = []
const REWARD = 'QuestFlagRewardPassiveCroneDropUsed'

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-areas-'))
  await mkdir(path.join(folder, 'logs'))
  log = path.join(folder, 'logs', 'Client.txt')
})
afterEach(async () => {
  await Promise.all(desks.splice(0).map((desk) => desk.setOn(false)))
  await rm(folder, { recursive: true, force: true })
})

async function open(): Promise<LiveDesk> {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
  desks.push(desk)
  await desk.start()
  await desk.look(true)
  return desk
}
const kept = async () => JSON.parse(await readFile(path.join(folder, 'poe2-live.json'), 'utf8'))

const ana = () =>
  pretendLog()
    .opened()
    .entered()
    .area('G1_1', 1)
    .level('Ana', 'Witch', 2)
    .take('w1')
    .area('G1_town', 15)
    .area('G2_1', 16)
    .level('Ana', 'Witch', 17)

it('knows the furthest act of the one played, and neither a hideout, a trial nor going back changes it', async () => {
  await writeFile(
    log,
    ana().area('HideoutFelled', 65).area('G3_10', 75).area('Abyss_Hub', 30).area('G1_4', 6).text()
  )
  const { character, campaign } = (await open()).state()
  expect(character?.level).toBe(17)
  expect(campaign).toEqual({ act: 2, actNow: 1, area: 16, rewards: [] })
})

it('says the endgame only of who went to a map or its town', async () => {
  await writeFile(log, ana().area('G6_town', 64).level('Ana', 'Witch', 62).text())
  const desk = await open()
  expect(desk.state().campaign?.act).toBe(6)
  await appendFile(log, pretendLog('2026/12/02 00:00:00').area('G_Endgame_Town', 65).text())
  await desk.look(true)
  expect(desk.state().campaign).toMatchObject({ act: 7, actNow: 7, area: 16 })
})

it('keeps each act with its own character, and gives nobody the one of who did not say yet', async () => {
  const both = ana().entered().area('G1_1', 1).level('Bia', 'Monk', 2).take('m1')
  await writeFile(log, both.text())
  const desk = await open()
  expect(desk.state().campaign?.act).toBe(1)
  await writeFile(log, both.entered().area('G4_1', 46).text())
  await desk.look(true)
  expect(desk.state().campaign).toMatchObject({ act: 1, actNow: null })
  await writeFile(log, both.level('Ana', 'Witch', 45).text())
  await desk.look(true)
  expect(desk.state().campaign?.act).toBe(4)
})

it('sees a bonus of the campaign as taken, and never as a point spent', async () => {
  await writeFile(log, ana().take(REWARD).take('w2').text())
  const { character, campaign } = (await open()).state()
  expect(campaign?.rewards).toEqual(['a1-frio'])
  expect(character?.taken).toEqual([101, 102])
})

it('opens what 0.5 left, and what it writes still opens there', async () => {
  await writeFile(log, ana().text())
  await (await open()).look(true)
  const { areas, ...before } = await kept()
  expect(areas.length).toBeGreaterThan(0)
  expect(before.version).toBe(1)
  expect(before.events.every(({ kind }: { kind: string }) => kind !== 'area')).toBe(true)
  await writeFile(path.join(folder, 'poe2-live.json'), JSON.stringify(before))
  const updated = await open()
  expect(updated.state().character?.level).toBe(17)
  expect(updated.state().campaign).toBeUndefined()
  await appendFile(log, pretendLog('2026/12/02 00:00:00').area('G2_4', 20).text())
  await updated.look(true)
  expect(updated.state().campaign).toMatchObject({ act: 2, area: 20 })
})

it('gives nobody the far areas of another one played without opening the game again', async () => {
  const both = ana()
    .area('G5_1', 55)
    .level('Ana', 'Witch', 56)
    .entered()
    .area('G1_1', 1)
    .level('Bia', 'Monk', 2)
    .take('m1')
    // Back to Ana in the menu of the game, which writes nothing.
    .area('G6_1', 61)
    .area('G_Endgame_Town', 65)
  await writeFile(log, both.text())
  const desk = await open()
  expect(desk.state().character?.level).toBe(2)
  expect(desk.state().campaign).toMatchObject({ act: 1, area: 1 })
  await writeFile(log, both.level('Ana', 'Witch', 65).text())
  await desk.look(true)
  expect(desk.state().campaign).toMatchObject({ act: 7, area: 61 })
})

it('is still where the last area says after the whole log is read again', async () => {
  const text = ana()
    .area('G2_town', 30)
    .area('G2_4', 20)
    .level('Ana', 'Witch', 30)
    .area('G3_1', 31)
    .text()
  await writeFile(log, text)
  await open()
  const before = await kept()
  await writeFile(path.join(folder, 'poe2-live.json'), JSON.stringify({ ...before, place: null }))
  const desk = await open()
  expect(desk.state().campaign).toMatchObject({ act: 3, actNow: 3 })
  expect((await kept()).areas).toEqual(before.areas)
})

it('takes no area from what people write', async () => {
  const chat = (words: string): string =>
    `2026/12/02 00:00:00 1234567 2caa1afc [INFO Client 4242] ${words}\r\n`
  const line = 'Generating level 65 area "G_Endgame_Town" with seed 1'
  await writeFile(
    log,
    ana().text() +
      ['#Rui: ', '@From Rui: ', '@De Rui: ', ': '].map((who) => chat(who + line)).join('')
  )
  expect((await open()).state().campaign).toMatchObject({ act: 2 })
  expect(JSON.stringify(await kept())).not.toMatch(/Rui|Ana|Generating/)
})

it('gives nobody the act of who played before the game was opened again, without a level or a point', async () => {
  const both = ana().entered().level('Bia', 'Monk', 2).take('m1').entered().area('G3_1', 20).text()
  const later = pretendLog('2026/12/01 12:00:00')
    .opened()
    .entered()
    .area('G1_5', 8)
    .level('Bia', 'Monk', 12)
  await writeFile(log, both + later.text())
  const desk = await open()
  expect(desk.state().character?.level).toBe(12)
  expect(desk.state().campaign).toMatchObject({ act: 1, area: 8 })
})

it('only supposes the one they said they opened the game with once it is opened another day', async () => {
  const both = ana().entered().level('Bia', 'Monk', 2).take('m1').entered()
  await writeFile(log, both.text())
  const desk = await open()
  const [, other] = desk.state().characters
  await desk.answer({ question: null, option: other!.id })
  expect(desk.state()).toMatchObject({ isSaid: true, className: 'witch' })
  await appendFile(log, pretendLog('2026/12/02 10:00:00').opened().entered().text())
  await desk.look(true)
  expect(desk.state()).toMatchObject({ isSupposed: true, className: 'witch' })
  expect(desk.state().isSaid).toBeUndefined()
})
