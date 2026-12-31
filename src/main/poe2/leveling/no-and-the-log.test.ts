import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { NO_MARKS, withMark, type LevelingMarks } from '../../../shared/poe2/leveling'
import { createLiveDesk } from '../live/live-desk'
import type { LiveDesk } from '../live/live-desk-type'
import { pretendLog, PRETEND_POINTS } from '../live/live-pretend.test-support'
import { planOf, readsGame } from './guide-from-files.test-support'
import { pretendGuide } from './leveling-pretend.test-support'
import { personOf } from './leveling-person'

readsGame()

const nodes = (count: number): number[] => Array.from({ length: count }, (_, at) => 90101 + at)
const { build } = pretendGuide([
  { title: 'Campaign 1-64', nodes: nodes(90), gems: [['Contagion']] },
  { title: 'Mapping 65-100', nodes: nodes(123), gems: [['Contagion']] }
])

let folder: string
let file: string
let desk: LiveDesk
let marks: LevelingMarks
/** Of the tree of the guide: the points of the pretend log are of another one. */
let spent: number
const lines = { written: 0 }

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-no-'))
  await mkdir(path.join(folder, 'logs'))
  file = path.join(folder, 'logs', 'Client.txt')
  marks = NO_MARKS
  lines.written = 0
})
afterEach(async () => {
  await desk.setOn(false)
  await rm(folder, { recursive: true, force: true })
})

type Log = ReturnType<typeof pretendLog>
/** Up to this level, with a point spent for each one. The app came in the middle: what the log tells of
 *  the campaign is not all of it. */
async function playedTo(level: number, beyond: number, from = level - 4): Promise<Log> {
  const log = pretendLog().opened().entered().area('G1_1', 1)
  for (let one = from; one <= level; one += 1) {
    log.levelInPortuguese('Ana', 'Bruxa', one)
  }
  spent = level - 1 + beyond
  await writeFile(file, '')
  desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => file,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
  await desk.start()
  await goOn(log.take('w1'))
  return log
}
async function goOn(log: Log): Promise<void> {
  const text = log.text()
  await appendFile(file, text.slice(lines.written))
  lines.written = text.length
  await desk.look(true)
}
const plan = () => {
  const person = personOf(desk.state(), null)
  return planOf(build, null, marks, { ...person, taken: new Set(nodes(spent)) })
}
const isAsked = (): boolean => plan().spare !== undefined
function sayNo(): void {
  const { acts, spare } = plan()
  marks = withMark(
    marks,
    acts.flatMap(({ steps }) => steps).find(({ id }) => id === spare)!,
    true
  )
  expect(isAsked()).toBe(false)
}

it.each([
  ['the level of the bonus', 34, 'G3_3'],
  ['the end of the campaign', 65, 'G5_4']
])('asks again after a no when they go where a bonus is, at %s', async (_, level, place) => {
  const log = await playedTo(level, 0)
  expect(isAsked()).toBe(true)
  sayNo()
  // Any other place says nothing.
  await goOn(log.area('G2_town', 30).area('G2_3', 25))
  expect(isAsked()).toBe(false)
  // Only going in brings no point: it is asked after they leave, and then no more.
  await goOn(log.area(place, level))
  expect(isAsked()).toBe(false)
  await goOn(log.area('G2_town', 30))
  expect(isAsked()).toBe(true)
  sayNo()
  await goOn(log.area('G2_3', 25).area('G2_town', 30).entered())
  expect(isAsked()).toBe(false)
  // And once for each time they go.
  await goOn(log.area(place, level))
  expect(isAsked()).toBe(false)
  await goOn(log.area('G2_3', 25))
  expect(isAsked()).toBe(true)
})

it('asks nothing for going back into the place from the town, nor for two parts of the same one', async () => {
  const log = await playedTo(66, 0)
  await goOn(log.area('G2_8', 28).area('G2_town', 30))
  sayNo()
  await goOn(log.area('G2_8', 28))
  expect(isAsked()).toBe(false)
  await goOn(log.area('G2_8a', 28))
  expect(isAsked()).toBe(false)
  await goOn(log.area('G2_town', 30))
  expect(isAsked()).toBe(true)
  sayNo()
  // Said before it was given: once more when they leave the town.
  await goOn(log.area('G2_3', 25))
  expect(isAsked()).toBe(true)
})

it('asks again in the town where the bonus is given, and once in all in the one after the campaign', async () => {
  const log = await playedTo(66, 0)
  await goOn(log.area('G1_13_1', 12).area('G1_12', 12))
  sayNo()
  await goOn(log.area('G1_town', 15))
  expect(isAsked()).toBe(true)
  sayNo()
  await goOn(log.area('G_Endgame_Town', 65))
  sayNo()
  await goOn(log.area('MapPretend', 66))
  sayNo()
  await goOn(log.area('G_Endgame_Town', 65).area('MapPretend', 67).area('G_Endgame_Town', 65))
  expect(isAsked()).toBe(false)
})

it('never asks for going where a bonus they said to have is', async () => {
  const log = await playedTo(66, 2)
  marks = { ...marks, steps: { 'bonus/a3-pontos-1': true } }
  sayNo()
  await goOn(log.area('G3_3', 34).area('G2_town', 30))
  expect(isAsked()).toBe(false)
})

it('does not go back to an old no after two points are spent and both given back', async () => {
  const log = await playedTo(66, 0)
  sayNo()
  spent += 2
  await goOn(log.take('w2').take('w3'))
  spent -= 2
  await goOn(log.giveBack('w3').giveBack('w2'))
  expect(isAsked()).toBe(true)
  sayNo()
  // One given back and spent again is the same point, and so is the one of a level.
  await goOn(log.giveBack('w1').take('w1'))
  expect(isAsked()).toBe(false)
  spent += 1
  await goOn(log.levelInPortuguese('Ana', 'Bruxa', 67).take('w2'))
  expect(isAsked()).toBe(false)
})

it('tells of the points of a mission after one that surely was skipped, once they leave its place', async () => {
  // All of the log is there, and it says that the first place was never seen.
  const log = await playedTo(12, 0, 2)
  expect(desk.state().campaign?.absent).toContain('a1-pontos-1')
  expect(isAsked()).toBe(false)
  await goOn(log.area('G1_13_1', 12))
  expect(isAsked()).toBe(false)
  await goOn(log.area('G1_town', 15))
  expect(isAsked()).toBe(true)
})
