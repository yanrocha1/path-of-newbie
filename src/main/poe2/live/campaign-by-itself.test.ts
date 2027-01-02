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

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-campaign-'))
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
async function told(text: string) {
  await writeFile(log, text)
  const { campaign } = (await open()).state()
  if (!campaign) {
    return campaign
  }
  const { absent: _, ...own } = campaign
  return own
}
const absentIn = async (text: string) => {
  await writeFile(log, text)
  return (await open()).state().campaign?.absent?.filter((id) => /pontos|frio|a1-spirit/.test(id))
}
const file = () => path.join(folder, 'poe2-live.json')
const kept = async () => JSON.parse(await readFile(file(), 'utf8'))

const ana = () => {
  const lines = pretendLog().opened().entered().area('G1_1', 1).level('Ana', 'Witch', 2)
  for (let level = 3; level < 13; level += 1) {
    lines.level('Ana', 'Witch', level)
  }
  return lines.take('w1')
}

it('marks the reward of the place the points came in, once', async () => {
  const text = ana().area('G1_11', 10).points().take('w2').area('G1_town', 15).text()
  expect((await told(text))?.rewards).toEqual(['a1-pontos-1'])
})

it('marks what somebody gives in town only when it can be no other', async () => {
  const lute = ana().area('G1_13_1', 12).area('G1_town', 15).points().take('w2')
  expect((await told(lute.text()))?.rewards).toEqual(['a1-pontos-2'])
})

it('marks neither while there are two it can be, and both once both came', async () => {
  const both = ana().area('G1_11', 10).area('G1_13_1', 12).area('G1_town', 15).points().take('w2')
  await writeFile(log, both.text())
  const desk = await open()
  expect(desk.state().campaign?.rewards).toEqual([])
  await writeFile(log, both.points().take('w3').text())
  await desk.look(true)
  expect(desk.state().campaign?.rewards).toEqual(['a1-pontos-1', 'a1-pontos-2'])
})

it('counts a place visited before the game was opened again, though nobody said whose it was', async () => {
  const text = ana()
    .entered()
    .area('G1_13_1', 12)
    .entered()
    .area('G1_11', 10)
    .area('G1_town', 15)
    .level('Ana', 'Witch', 13)
    .points()
    .take('w2')
    .text()
  expect((await told(text))?.rewards).toEqual([])
})

it('marks nothing where a book kept from another place may have been used', async () => {
  const carried = ana().area('G1_11', 10).area('G2_4_1', 21).points().take('w2')
  await writeFile(log, carried.text())
  const desk = await open()
  expect(desk.state().campaign?.rewards).toEqual([])
  await writeFile(log, carried.points().take('w3').text())
  await desk.look(true)
  expect(desk.state().campaign?.rewards).toEqual(['a1-pontos-1', 'a2-pontos-1'])
})

it('goes on marking after a boss that was passed by', async () => {
  const passed = ana().area('G1_11', 10).area('G2_4_1', 21).points().take('w2')
  for (let level = 13; level < 25; level += 1) {
    passed.level('Ana', 'Witch', level)
  }
  const next = passed.area('G3_3', 34).points().take('w3')
  expect((await told(next.text()))?.rewards).toEqual(['a3-pontos-1'])
  await rm(file())
  const back = next.area('G1_11', 10).points().take('w4')
  expect((await told(back.text()))?.rewards).toEqual(['a1-pontos-1', 'a2-pontos-1', 'a3-pontos-1'])
})

it('believes nobody who writes the same words in the chat', async () => {
  const words = 'You have received 2 Weapon Set Passive Skill Points.'
  const chat = ana().area('G1_11', 10)
  for (const who of ['Rui: ', '#Rui: ', '$Rui: ', '%Rui: ', '&Rui: ', '@From Rui: ', '@To Rui: ']) {
    chat
      .said(who + words)
      .said(`${who}: ${words}`)
      .said(`${who}Achivement stored: FRAct1Complete`)
  }
  chat
    .said(`Rui: greetings\u2028: ${words}`)
    .said(`: Rui ${words}`)
    .said(`${words} greetings`)
    .said(`: ${words} greetings`)
  const campaign = await told(chat.take('w2').text())
  expect(campaign).toEqual({ act: 1, actNow: 1, area: 10, rewards: [] })
  expect(JSON.stringify(await kept())).not.toMatch(/Rui|Ana|received|greetings/)
})

it('takes the line with nothing before it as well, and not the one that is cut', async () => {
  const line = 'You have received 2 Weapon Set Passive Skill Points.'
  const whole = ana().area('G1_11', 10).said(line).take('w2').text()
  expect((await told(whole))?.rewards).toEqual(['a1-pontos-1'])
  const cut = ana().area('G2_4_1', 21).said(line).text().slice(0, -8)
  await rm(file())
  expect((await told(cut))?.rewards).toEqual([])
})

const two = () =>
  ana()
    .area('G1_11', 10)
    .points()
    .take('w2')
    .entered()
    .area('G1_1', 1)
    .level('Bia', 'Monk', 2)
    .take('m1')

it('keeps the rewards of each character apart, also from a log written before', async () => {
  await writeFile(log, two().area('G1_13_1', 12).area('G1_town', 15).points().take('m2').text())
  const desk = await open()
  expect(desk.state().campaign?.rewards).toEqual(['a1-pontos-2'])
  const [, other] = desk.state().characters
  await desk.answer({ question: null, option: other!.id })
  expect(desk.state().campaign?.rewards).toEqual(['a1-pontos-1'])
})

it('gives nobody the points that came right before another one showed up without a word', async () => {
  const quiet = two().area('G1_11', 10).points().level('Ana', 'Witch', 13).take('w3')
  await writeFile(log, quiet.text())
  const desk = await open()
  expect(desk.state().campaign?.rewards).toEqual(['a1-pontos-1'])
  const [, other] = desk.state().characters
  await desk.answer({ question: null, option: other!.id })
  expect(desk.state().campaign?.rewards).toEqual([])
})

it('rules nothing out of a character whose beginning is gone', async () => {
  const later = (code: string) =>
    pretendLog().opened().entered().level('Ana', 'Witch', 20).take('w5').area(code, 21)
  const town = later('G2_4_1').area('G2_town', 30).points().take('w6').text()
  expect((await told(town))?.rewards).toEqual([])
  await rm(file())
  expect((await told(later('G2_4_1').points().take('w6').text()))?.rewards).toEqual(['a2-pontos-1'])
})

it('goes on asking with the game in Portuguese', async () => {
  const text = pretendLog()
    .opened()
    .entered()
    .area('G1_1', 1)
    .levelInPortuguese('Ana', 'Bruxa', 2)
    .take('w1')
    .area('G1_11', 10)
    .said(': Você recebeu 2 Pontos de Habilidade Passiva de Conjunto de Armas.')
    .take('w2')
    .text()
  expect(await told(text)).toEqual({ act: 1, actNow: 1, area: 10, rewards: [] })
})

it('takes an achievement only of who is there when it first comes', async () => {
  const done = ana()
    .area('G1_15', 15)
    .stored('FRAct1Complete')
    .area('G2_13', 22)
    .stored('FRAscend1')
    .take('w2')
  const first = await told(done.text())
  expect(first).toMatchObject({ act: 2, trials: 1 })
  const second = done
    .entered()
    .area('G1_15', 1)
    .level('Bia', 'Monk', 2)
    .take('m1')
    .stored('FRAct1Complete')
    .area('G2_13', 1)
    .stored('FRAscend1')
  await writeFile(log, second.take('m2').text())
  const desk = await open()
  expect(desk.state().campaign?.trials).toBeUndefined()
})

it('ends the act by the achievement alone, and not by one that came anywhere else', async () => {
  const end = ana().area('G1_15', 15).stored('FRAct1Complete').take('w2').text()
  expect((await told(end))?.act).toBe(2)
  await rm(file())
  const other = ana().area('G1_15', 15).stored('FRAct4Complete').stored('FRAscend2').take('w2')
  expect(await told(other.text())).toEqual({ act: 1, actNow: 1, area: 15, rewards: [] })
})

it('finds in the log what 0.9 passed over, and loses nothing it kept', async () => {
  await writeFile(log, ana().area('G1_11', 10).points().take('w2').text())
  await open()
  const { signs, ...before } = await kept()
  expect(signs.list).toHaveLength(2)
  await writeFile(file(), JSON.stringify(before))
  const updated = await open()
  expect(updated.state().campaign?.rewards).toEqual(['a1-pontos-1'])
  expect(await kept()).toEqual({ ...before, signs })
  // 0.9 again for a while, which carries them along without reading more.
  const later = pretendLog('2026/12/02 10:00:00').entered().area('G2_4_1', 21).points().take('w3')
  await appendFile(log, later.text())
  const { signs: _, ...without } = await kept()
  await writeFile(file(), JSON.stringify(without))
  await open()
  const now = await kept()
  await writeFile(file(), JSON.stringify({ ...now, signs }))
  expect((await open()).state().campaign?.rewards).toEqual(['a1-pontos-1', 'a2-pontos-1'])
})

it('rules nothing out when the log begins after what 0.9 kept', async () => {
  await writeFile(log, ana().area('G1_11', 10).take('w2').text())
  await open()
  const { signs: _, ...before } = await kept()
  await writeFile(file(), JSON.stringify(before))
  const later = pretendLog('2026/12/02 10:00:00').opened().entered().area('G1_13_1', 12)
  await writeFile(log, later.area('G1_town', 15).take('w3').points().take('w4').text())
  expect((await open()).state().campaign?.rewards).toEqual([])
})

it('rules nothing out when the log was erased with the app closed', async () => {
  await writeFile(log, ana().area('G1_11', 10).take('w2').text())
  await open()
  expect((await kept()).signs.isWhole).toBe(true)
  const later = pretendLog('2026/12/02 10:00:00').opened().entered().area('G1_13_1', 12)
  await writeFile(log, later.area('G1_town', 15).take('w3').points().take('w4').text())
  expect((await open()).state().campaign?.rewards).toEqual([])
  expect((await kept()).signs.isWhole).toBe(false)
})

it('is still the same after the whole log is read again', async () => {
  await writeFile(log, ana().area('G1_11', 10).points().take('w2').text())
  await open()
  const before = await kept()
  await writeFile(file(), JSON.stringify({ ...before, place: null }))
  expect((await open()).state().campaign?.rewards).toEqual(['a1-pontos-1'])
  expect((await kept()).signs).toEqual(before.signs)
})

it('says which bonus surely lacks, and nothing where it cannot know', async () => {
  const first = ana().area('G1_11', 10).points().take('w2').area('G1_13_1', 12)
  // The first came, and the game would have written the second.
  const surely = await absentIn(first.text())
  expect(surely).toEqual(expect.arrayContaining(['a1-pontos-2', 'a2-pontos-1']))
  expect(surely).not.toContain('a1-pontos-1')
  // This log never wrote a bonus by its name, as most never do: none of those is known to lack.
  expect(surely).not.toContain('a1-frio')
  const writes = await absentIn(first.take('QuestFlagRewardPassiveCroneDropUsed').text())
  expect(writes).toContain('a1-spirit')
  expect(writes).not.toContain('a1-frio')
  // Two it may be of: neither is said to lack.
  const either = ana().area('G1_11', 10).area('G1_13_1', 12).area('G1_town', 15).points().take('w2')
  const lacks = await absentIn(either.text())
  expect(lacks).not.toContain('a1-pontos-1')
  expect(lacks).not.toContain('a1-pontos-2')
  expect(lacks).toContain('a2-pontos-1')
})

it('does not say it of a line it cannot read', async () => {
  // They were there, and in another language the line of the points is not read.
  const silent = await absentIn(ana().area('G1_11', 10).take('w2').text())
  expect(silent).not.toContain('a1-pontos-1')
  expect(silent).toContain('a1-pontos-2')
})
