import { appendFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'
import { stampOf } from './log-overlap'
import { OwnDeath } from './own-death'
import type { Rebuilt } from './rebuilt'

let folder: string
let log: string
let desk: LiveDesk

const newDesk = (): LiveDesk =>
  createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    changed: () => {}
  })
const minutesAgo = (minutes: number): string => stampOf(new Date(Date.now() - minutes * 60_000))
const begun = (from = minutesAgo(5)) =>
  pretendLog(from).opened().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 3).take('w2')
type Log = ReturnType<typeof begun>

/** What the game writes after what was read already. */
async function goOn(lines: Log, more: (lines: Log) => Log): Promise<void> {
  const before = lines.text().length
  await appendFile(log, more(lines).text().slice(before))
  await desk.look(true)
}
async function open(lines: Log): Promise<Log> {
  await writeFile(log, lines.text())
  await desk.setOn(true)
  await desk.look(true)
  return lines
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-own-'))
  log = path.join(folder, 'Client.txt')
  desk = newDesk()
})
afterEach(async () => {
  await desk.setOn(false)
  await rm(folder, { recursive: true, force: true })
})

it('tells that the character in play died, once for however many times, in both languages', async () => {
  const lines = await open(begun())
  expect(desk.state().death).toBeUndefined()
  await goOn(lines, (one) => one.died('Ana'))
  const first = desk.state().death
  expect(first).toMatch(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d$/)
  await goOn(lines, (one) => one.died('Ana').diedInPortuguese('Ana'))
  expect(desk.state().death! > first!).toBe(true)
})

it('says nothing of the death of somebody else', async () => {
  const lines = await open(begun())
  await goOn(lines, (one) => one.died('Bia').level('Bia', 'Monk', 9).diedInPortuguese('Bia'))
  expect(desk.state().death).toBeUndefined()
  // Not even of one who passes by with the person's own class and level.
  await goOn(lines, (one) => one.level('Cau', 'Witch', 3).died('Cau'))
  expect(desk.state().death).toBeUndefined()
})

it('waits to be sure who the person is in a log that lost its beginning', async () => {
  const lines = await open(pretendLog(minutesAgo(5)).opened().level('Bia', 'Monk', 40).take('w5'))
  await goOn(lines, (one) => one.died('Bia'))
  expect(desk.state().death).toBeUndefined()
})

it('does not count what happened long before it was read', async () => {
  await open(begun(minutesAgo(90)).died('Ana'))
  expect(desk.state()).toMatchObject({ character: { level: 3 } })
  expect(desk.state().death).toBeUndefined()
})

it('ends when the game is opened again, or another character comes', async () => {
  const lines = await open(begun().died('Ana'))
  expect(desk.state().death).toBeDefined()
  await goOn(lines, (one) => one.entered())
  expect(desk.state().death).toBeUndefined()
  await goOn(lines, (one) => one.take('w3').died('Ana'))
  expect(desk.state().death).toBeDefined()
  await goOn(lines, (one) => one.level('Dora', 'Monk', 2).take('m1').level('Dora', 'Monk', 3))
  expect(desk.state().className).toBe('monk')
  expect(desk.state().death).toBeUndefined()
})

it('does not tell the same death again when the app is opened again', async () => {
  const lines = await open(begun())
  await goOn(lines, (one) => one.died('Ana'))
  expect(desk.state().death).toBeDefined()
  const next = newDesk()
  await next.start()
  await next.look(true)
  const { character, death } = next.state()
  await next.setOn(false)
  expect(character).toMatchObject({ level: 3 })
  expect(death).toBeUndefined()
})

it('leaves no death, name or place in any file, and forgets it when turned off', async () => {
  const lines = await open(begun())
  await goOn(lines, (one) =>
    one.said('You have entered Pretend Town.').said('@From Bia: hello').died('Bia').died('Ana')
  )
  expect(JSON.stringify(desk.state())).not.toMatch(/Ana|Bia|Pretend Town|hello/)
  const at = desk.state().death!
  for (const file of (await readdir(folder)).filter((name) => name !== 'Client.txt')) {
    const text = await readFile(path.join(folder, file), 'utf8')
    expect(text).not.toMatch(/Ana|Bia|Pretend Town|hello|death/)
    expect(text).not.toContain(at)
  }
  await desk.setOn(false)
  expect(desk.state().death).toBeUndefined()
  await desk.setOn(true)
  expect(desk.state().on).toBe(true)
})

it('is over after half an hour, and after the clock was set back', () => {
  const death = new OwnDeath()
  const now = new Date('2026-12-01T21:00:00')
  const rebuilt = {
    current: 'ana',
    owner: { who: 'a', levelAt: '', isSure: true },
    opened: null
  } as unknown as Rebuilt
  death.hear([{ kind: 'death', at: '2026/12/01 21:00:00', who: 'a' }], rebuilt, now)
  const after = (minutes: number) =>
    death.part(rebuilt, new Date(now.getTime() + minutes * 60_000)).death
  expect(after(29)).toBe('2026/12/01 21:00:00')
  expect(after(31)).toBeUndefined()
  expect(after(-120)).toBeUndefined()
})
