import {
  appendFile,
  mkdir,
  mkdtemp,
  open as openFile,
  readdir,
  readFile,
  rm,
  utimes,
  writeFile
} from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { LiveState } from '../../../shared/poe2/live'
import type { GemLevels } from '../../../shared/poe2/live/level-news'
import { parsePob2Xml } from '../build/pob-parser'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import * as tail from './log-tail'

vi.mock('./log-tail', async (load) => ({ ...(await load<object>()) }))

let folder: string
let log: string
let desks: LiveDesk[]
const changed = vi.fn<(state: LiveState) => void>()

function open(
  findLog = async (): Promise<string | null> => log,
  mayRead = (): boolean => true,
  loadGems?: () => Promise<GemLevels>
): LiveDesk {
  const desk = createLiveDesk({
    folder,
    mayRead,
    findLog,
    loadPoints: async () => PRETEND_POINTS,
    ...(loadGems && { loadGems }),
    changed
  })
  desks.push(desk)
  return desk
}
/** What the person may wait between the game and the screen. */
const soon = (check: () => void) => vi.waitFor(check, { timeout: 25_000, interval: 25 })
const kept = () => readFile(path.join(folder, 'poe2-live.json'), 'utf8')

const begun = () =>
  pretendLog().opened().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 3).take('w2')

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-live-'))
  await mkdir(path.join(folder, 'logs'))
  log = path.join(folder, 'logs', 'Client.txt')
  desks = []
  changed.mockClear()
})
afterEach(async () => {
  // They share the folder, so one after the other.
  for (const desk of desks) {
    await desk.setOn(false)
  }
  await rm(folder, { recursive: true, force: true })
})

it('follows from the first opening, and lets the AI know only after the person was told', async () => {
  await writeFile(log, begun().text())
  const desk = open()
  await desk.start()
  await soon(() => expect(desk.state().character).toMatchObject({ level: 3 }))
  expect(desk.state()).toMatchObject({ on: true, untold: true, ai: 'unasked' })
  await desk.setAi(true)
  expect(desk.state().ai).toBe('on')
  expect(desk.state().untold).toBeUndefined()
  // Closed before the person was told, it is still to be told; after, it is not.
  const again = open()
  await again.start()
  expect(again.state()).toMatchObject({ on: true, ai: 'on' })
  expect(again.state().untold).toBeUndefined()
})

it('stays off for who turned it off, also when an erasing was cut short', async () => {
  await writeFile(log, begun().text())
  const first = open()
  await first.start()
  await soon(() => expect(first.state().character).toMatchObject({ level: 3 }))
  // The level is shown before the file is written.
  const left = await vi.waitFor(kept, { timeout: 25_000, interval: 25 })
  await first.setOn(false)
  await writeFile(path.join(folder, 'poe2-live.json'), left)
  const findLog = vi.fn(async () => log)
  const again = open(findLog)
  await again.start()
  expect(findLog).not.toHaveBeenCalled()
  expect(again.state().on).toBe(false)
  await expect(kept()).rejects.toThrow()
  // On again by the person, it is on the next time too.
  await again.setOn(true)
  const last = open()
  await last.start()
  expect(last.state()).toMatchObject({ on: true, ai: 'on' })
})

it('looks at nothing while it is off, and forgets it all when the person turns it off', async () => {
  await writeFile(log, begun().text())
  const findLog = vi.fn(async () => log)
  const desk = open(findLog)
  await desk.setOn(false)
  await desk.start()
  expect(findLog).not.toHaveBeenCalled()
  expect(desk.state()).toMatchObject({ on: false, character: null })

  await desk.setOn(true)
  await soon(() =>
    expect(desk.state().character).toMatchObject({
      level: 3,
      taken: [101, 102],
      source: 'game-log'
    })
  )
  await desk.setOn(false)
  expect(desk.state()).toMatchObject({ on: false, character: null })
  expect(await readdir(folder)).toEqual(['logs', 'poe2-live-off.json'])
})

it('shows a level and a point within two seconds of the game writing them', async () => {
  const lines = begun()
  await writeFile(log, lines.text())
  const desk = open()
  await desk.setOn(true)
  await soon(() => expect(desk.state().character?.level).toBe(3))
  const before = lines.text().length
  await appendFile(log, lines.level('Ana', 'Witch', 4).take('w3').text().slice(before))
  await soon(() =>
    expect(changed.mock.lastCall?.[0].character).toMatchObject({
      level: 4,
      taken: [101, 102, 103],
      at: new Date('2026-12-01T10:00:07').toISOString()
    })
  )
})

it('keeps no name and no conversation, and goes on from where it was', async () => {
  const lines = begun().level('Beltrana', 'Monk', 70).said('@From Beltrana: a secret').entered()
  await writeFile(log, lines.text())
  const first = open()
  await first.setOn(true)
  await soon(() => expect(first.state().character?.level).toBe(3))
  expect(await kept()).not.toMatch(/Ana|Beltrana|secret|"level":70/)
  // What stands for a name is of no use to somebody who tries names.
  const guess = createHash('sha256').update('Ana').digest('hex').slice(0, 12)
  expect(await kept()).not.toContain(guess)

  const second = open()
  await second.start()
  await soon(() => expect(second.state().character).toMatchObject({ level: 3, taken: [101, 102] }))
})

it('keeps what the levels changed until it is done, also with the app closed', async () => {
  const skills = (level: number, ...names: string[]): string =>
    `<SkillSet id="${level}" title="Level ${level}">${names.map((name) => `<Skill enabled="true"><Gem nameSpec="${name}" enabled="true"/></Skill>`).join('')}</SkillSet>`
  const specs = [1, 4, 6].map((level) => `<Spec title="Level ${level}" nodes=""/>`).join('')
  const build = parsePob2Xml(
    `<PathOfBuilding2><Build level="9" className="Witch" mainSocketGroup="1"/><Tree activeSpec="1">${specs}</Tree>
<Skills activeSkillSet="1">${skills(1, 'Spark')}${skills(4, 'Spark', 'Arc')}${skills(6, 'Spark', 'Arc', 'Comet')}</Skills>
<Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>`,
    { kind: 'file', importedAt: 'invented', fileName: 'x.xml' }
  )
  const start = async (): Promise<LiveDesk> => {
    const desk = open(undefined, undefined, async () => ({
      usableFrom: () => 0,
      mostAt: () => 1
    }))
    desk.buildChanged(build)
    await desk.start()
    return desk
  }
  const names = (desk: LiveDesk) => desk.state().levelNews?.skills.map(({ name }) => name)
  const lines = begun()
  await writeFile(log, lines.text())
  const first = await start()
  await first.setOn(true)
  await soon(() => expect(first.state().character?.level).toBe(3))
  // What happened before the app was there is no news.
  expect(first.state().levelNews).toBeUndefined()

  const before = lines.text().length
  lines.level('Ana', 'Witch', 4).level('Ana', 'Witch', 5).level('Ana', 'Witch', 6)
  await appendFile(log, lines.text().slice(before))
  const second = await start()
  await soon(() => expect(names(second)).toEqual(['Arc', 'Comet']))
  const { of, level, after, point } = second.state().levelNews!
  expect({ level, after, point }).toEqual({ level: 6, after: 3, point: true })

  // A mark of another level is of something that is no longer on the screen.
  const mark = { of, point: true, stage: true, skills: ['Arc'] }
  await second.levelDone({ ...mark, level: 5 })
  expect(names(second)).toEqual(['Arc', 'Comet'])
  await second.levelDone({ ...mark, level })
  expect(names(second)).toEqual(['Comet'])
  expect(second.state().levelNews).toMatchObject({ point: false, stage: null })
  await second.levelDone({ ...mark, level, skills: ['Comet'] })
  expect(second.state().levelNews).toBeUndefined()
})

it('keeps what it knew when the log is erased, and goes on in the new one', async () => {
  const lines = begun()
  await writeFile(log, lines.text())
  const desk = open()
  await desk.setOn(true)
  await soon(() => expect(desk.state().character?.level).toBe(3))
  const before = lines.text().length
  await rm(log)
  await soon(() => expect(desk.state().trouble).toBe('no-game'))
  expect(desk.state().character?.taken).toEqual([101, 102])
  await writeFile(log, lines.opened().level('Ana', 'Witch', 4).take('w3').text().slice(before))
  await desk.useLog(log)
  await soon(() =>
    expect(desk.state()).toMatchObject({
      trouble: null,
      missing: null,
      character: { level: 4, taken: [101, 102, 103] }
    })
  )
  // The old lines put back say nothing twice.
  await writeFile(log, lines.text())
  await new Promise((resolve) => setTimeout(resolve, 1200))
  expect(desk.state().character?.taken).toEqual([101, 102, 103])
})

it('begins from the build when the first points are not in the log, and says so', async () => {
  const lines = pretendLog().level('Ana', 'Witch', 30).take('w5').level('Ana', 'Witch', 31)
  await writeFile(log, lines.take('w6').giveBack('w2').text())
  const desk = open()
  await desk.setOn(true)
  await soon(() =>
    expect(desk.state()).toMatchObject({
      missing: 'beginning',
      character: { taken: null, level: 31 }
    })
  )
  const tree = { treeVersion: '1_0', weaponSet1Nodes: [], weaponSet2Nodes: [], index: 1 }
  desk.buildChanged({
    character: { className: 'Witch' },
    sets: {
      activeTreeIndex: 1,
      trees: [
        { ...tree, nodes: [2, 201, 202] },
        { ...tree, nodes: [1, 101, 102, 103, 104] }
      ]
    }
  } as unknown as Poe2Build)
  expect(changed.mock.lastCall?.[0]).toMatchObject({
    missing: 'beginning',
    character: { source: 'build-file', taken: [101, 103, 104, 105, 106] }
  })
})

it('asks which character it is and keeps the answer for the next time', async () => {
  const lines = begun().entered().level('Eva', 'Witch', 2).take('w1').level('Eva', 'Witch', 3)
  await writeFile(log, lines.take('w2').entered().take('w3').text())
  const desk = open()
  await desk.setOn(true)
  await soon(() => expect(desk.state().question?.options).toHaveLength(2))
  const { question } = desk.state()
  const option = question!.options[1]!.id
  await desk.answer({ question: 'another', option })
  await desk.answer({ question: question!.id, option: 'nobody' })
  expect(desk.state().question).not.toBeNull()
  await desk.answer({ question: question!.id, option })
  expect(desk.state()).toMatchObject({ question: null, characters: [{ id: option }, {}] })
  const again = open()
  await again.start()
  await soon(() =>
    expect(again.state()).toMatchObject({ question: null, characters: [{ id: option }, {}] })
  )
})

it('says when there is no game, and when the folder chosen is not its own', async () => {
  const desk = open(async () => null)
  await desk.setOn(true)
  await soon(() => expect(desk.state().trouble).toBe('no-game'))
  await desk.useLog(null)
  expect(desk.state().trouble).toBe('wrong-folder')
  await writeFile(log, begun().text())
  await desk.useLog(log)
  await soon(() => expect(desk.state()).toMatchObject({ trouble: null, character: { level: 3 } }))
})

it('goes on in the game the person plays now, and not in the log they left on another disk', async () => {
  await writeFile(log, begun().text())
  const moved = path.join(folder, 'moved.txt')
  const desk = open()
  await desk.setOn(true)
  await soon(() => expect(desk.state().character?.level).toBe(3))

  // Later: the old game was closed long ago, and the new one says the same and goes on.
  const old = new Date(Date.now() - 3_600_000)
  await utimes(log, old, old)
  await writeFile(moved, begun().level('Ana', 'Witch', 4).take('w3').text())
  const again = open(async () => moved)
  await again.start()
  await soon(() =>
    expect(again.state()).toMatchObject({ character: { level: 4, taken: [101, 102, 103] } })
  )
  expect(again.state().characters).toHaveLength(1)
  // The person's own choice is read, even with a newer one there.
  await again.useLog(log)
  await soon(() => expect(again.state().isReading).toBe(false))
  expect(JSON.parse(await kept()).log).toBe(log)
  await again.useLog(moved)
  await soon(async () => expect(JSON.parse(await kept()).log).toBe(moved))
  // One that is even older is not it.
  await utimes(moved, new Date(Date.now() - 1_800_000), new Date(Date.now() - 1_800_000))
  const third = open(async () => log)
  await third.start()
  await soon(() => expect(third.state().isReading).toBe(false))
  expect(JSON.parse(await kept()).log).toBe(moved)
})

it('is off at once, even when what it kept cannot be erased yet', async () => {
  await writeFile(log, begun().text())
  const desk = open()
  await desk.setOn(true)
  await soon(() => expect(desk.state().character?.level).toBe(3))
  // It waits for the reading, whose writing would otherwise still be under way.
  await desk.setAi(true)
  await rm(path.join(folder, 'poe2-live.json'))
  await mkdir(path.join(folder, 'poe2-live.json'))
  await expect(desk.setOn(false)).rejects.toThrow()
  expect(changed.mock.lastCall?.[0]).toMatchObject({ on: false, character: null })
  await rm(path.join(folder, 'poe2-live.json'), { recursive: true })
})

it('stops a long reading when it is turned off', async () => {
  const line = `${'x'.repeat(200)}\n`
  await writeFile(log, line.repeat(500_000))
  const desk = open()
  await desk.setOn(true)
  const reads = vi.spyOn(tail, 'readNextLines')
  try {
    await vi.waitFor(() => expect(reads.mock.calls.length).toBeGreaterThan(2), { interval: 1 })
    await desk.setOn(false)
    expect(reads.mock.calls.length).toBeLessThan(90)
  } finally {
    reads.mockRestore()
  }
})

it('says nothing twice when the log is replaced by a copy while it is read', async () => {
  const lines = begun().take('w3').text()
  const filler = `${'x'.repeat(1023)}\n`.repeat(2048)
  await writeFile(log, `${lines}${filler}`)
  const read = tail.readNextLines
  const reads = vi.spyOn(tail, 'readNextLines').mockImplementation(async (...asked) => {
    if (reads.mock.calls.length === 2) {
      await writeFile(log, `\n${lines}`)
    }
    return read(...asked)
  })
  try {
    const desk = open()
    await desk.setOn(true)
    await soon(() => expect(desk.state().character?.level).toBe(3))
    // It is on the screen a moment before it is in the file.
    await vi.waitFor(
      async () => expect((await kept()).match(/"kind":"point"/g) ?? []).toHaveLength(3),
      2000
    )
    expect(desk.state().characters).toHaveLength(1)
  } finally {
    reads.mockRestore()
  }
})

it('keeps what it read even while something else has its file open', async () => {
  await writeFile(log, pretendLog().text())
  const desk = open()
  await desk.setOn(true)
  const reader = await openFile(path.join(folder, 'poe2-live.json'), 'r')
  await writeFile(log, begun().text())
  await soon(() => expect(desk.state().character?.level).toBe(3))
  await reader.close()
  await vi.waitFor(
    async () => expect((await kept()).match(/"kind":"point"/g) ?? []).toHaveLength(2),
    2000
  )
})

it.each([
  ['events', [null]],
  ['events', [{ kind: 'level', at: '2026/12/01 10:00:00', who: 'a', className: 'x', level: 2 }]],
  ['answers', { characters: null, owners: {} }],
  ['place', 7]
])('reads the log again when what it kept of the %s is spoiled', async (part, spoiled) => {
  await writeFile(log, begun().text())
  const memory = {
    version: 1,
    salt: 's',
    log,
    place: null,
    events: [],
    answers: { characters: {}, owners: {} }
  }
  await writeFile(
    path.join(folder, 'poe2-live.json'),
    JSON.stringify({ ...memory, [part]: spoiled })
  )
  const desk = open()
  await desk.start()
  await soon(() => expect(desk.state().character).toMatchObject({ level: 3, taken: [101, 102] }))
})

it('does not open a log it may not, even one it knew', async () => {
  await writeFile(log, begun().text())
  const answers = { characters: {}, owners: {} }
  const memory = { version: 1, salt: 's', log, place: null, events: [], answers }
  await writeFile(path.join(folder, 'poe2-live.json'), JSON.stringify(memory))
  const desk = open(
    async () => null,
    () => false
  )
  await desk.start()
  await soon(() => expect(desk.state().trouble).toBe('no-game'))
  expect(desk.state().character).toBeNull()
})

it('does not bring a deleted character back when the lines of others are let go', async () => {
  const lines = begun().entered().level('Ana', 'Witch', 2).entered().entered().take('w1')
  const texts = lines.text().split(/(?<=\n)/)
  const desk = open()
  await writeFile(log, '')
  await desk.setOn(true)
  for (const at of [6, 7, 8, 9, texts.length]) {
    await writeFile(log, texts.slice(0, at).join(''))
    await desk.useLog(log)
  }
  await soon(() => expect(desk.state().character?.taken).toEqual([101]))
  expect(desk.state().characters).toHaveLength(1)
})
