import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { readBundledAtlas } from '../atlas/bundled-atlas'
import { atlasIdsOf, idsOnce, type AtlasIds } from './atlas-lines'
import { createLiveDesk } from './live-desk'
import type { LiveDesk } from './live-desk-type'
import { pretendLog, PRETEND_POINTS } from './live-pretend.test-support'

const FOLDER = path.resolve(import.meta.dirname, '../../../../resources/poe2-atlas')
const IDS = atlasIdsOf((await readBundledAtlas(FOLDER))!.en)!
const LATTICE = 'WhiteEssencesNotable'
const DOWSING = 'WhiteEssencesMultichoice_'
const FOG = 'AtlasDeliriumSmall10'

let folder: string
let log: string
const desks: LiveDesk[] = []
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-atlas-log-'))
  await mkdir(path.join(folder, 'logs'))
  log = path.join(folder, 'logs', 'Client.txt')
})
afterEach(async () => {
  await Promise.all(desks.splice(0).map((desk) => desk.setOn(false)))
  await rm(folder, { recursive: true, force: true })
})

async function open(loadAtlas = async (): Promise<AtlasIds | null> => IDS): Promise<LiveDesk> {
  const desk = createLiveDesk({
    folder,
    mayRead: () => true,
    findLog: async () => log,
    loadPoints: async () => PRETEND_POINTS,
    loadAtlas,
    changed: () => {}
  })
  desks.push(desk)
  await desk.start()
  await desk.look(true)
  return desk
}
const KEPT = 'poe2-live.json'
const kept = async () => JSON.parse(await readFile(path.join(folder, KEPT), 'utf8'))
const heard = (desk: LiveDesk) =>
  (desk.state().atlas ?? []).map(({ who, tree, point, taken }) => [
    desk.state().characters.find(({ id }) => id === who)?.className ?? who,
    tree,
    point,
    taken
  ])

const ana = () =>
  pretendLog().opened().entered().level('Ana', 'Witch', 2).take('w1').level('Ana', 'Witch', 70)

it('tells a point of the Atlas at once, of the main tree and of a mechanic, and one given back', async () => {
  await writeFile(log, ana().text())
  const desk = await open()
  expect(desk.state().atlas).toBeUndefined()
  await appendFile(log, pretendLog('2026/12/01 11:00:00').take(LATTICE, DOWSING, FOG).text())
  await desk.look(true)
  expect(heard(desk)).toEqual([
    ['witch', 'main', IDS.byLogId.get(LATTICE)!.point, true],
    ['witch', 'main', 63810, true],
    ['witch', 'tree-3', IDS.byLogId.get(FOG)!.point, true]
  ])
  await appendFile(log, pretendLog('2026/12/01 11:10:00').giveBack(DOWSING).text())
  await desk.look(true)
  expect(heard(desk).at(-1)).toEqual(['witch', 'main', 63810, false])
  expect(heard(desk)).toHaveLength(4)
  // None of them is a point of the character, nor of a tree the app does not know.
  expect(desk.state()).toMatchObject({ character: { taken: [101] }, trouble: null })
})

it('finds the ones an older version read past, once, and what it writes still opens there', async () => {
  await writeFile(log, ana().take(LATTICE, 'w2').giveBack(LATTICE).take(LATTICE, DOWSING).text())
  await open(async () => null)
  const { atlas, ...before } = await kept()
  expect(atlas).toBeUndefined()
  expect(before.version).toBe(1)
  expect(JSON.stringify(before)).not.toContain('Essences')
  const updated = await open()
  expect(heard(updated).map(([, , , taken]) => taken)).toEqual([false, true, true])
  expect(updated.state().character?.taken).toEqual([101, 102])
  const { lines } = (await kept()).atlas
  expect(lines).toHaveLength(4)
  await appendFile(log, pretendLog('2026/12/02 11:00:00').take(FOG).text())
  await updated.look(true)
  await open()
  expect((await kept()).atlas.lines.slice(0, 4)).toEqual(lines)
  expect((await kept()).atlas.lines).toHaveLength(5)
})

it('does not lose the ones written while the Atlas could not be read', async () => {
  await writeFile(log, ana().take(LATTICE).text())
  await open()
  await appendFile(log, pretendLog('2026/12/02 11:00:00').take(FOG).text())
  await open(async () => null)
  expect(heard(await open())).toHaveLength(2)
})

it('keeps what it knows when the log is deleted, and goes on with the new one', async () => {
  await writeFile(log, ana().take(LATTICE, DOWSING).text())
  const desk = await open()
  await writeFile(log, pretendLog('2026/12/05 09:00:00').opened().entered().take(FOG).text())
  await desk.look(true)
  // Ana is the only one there is.
  expect(heard(desk).map(([who]) => who)).toEqual(['witch', 'witch', 'witch'])
})

it('gives each character its own, and to nobody the ones it cannot tell', async () => {
  const both = ana()
    .take(LATTICE)
    .entered()
    .level('Bia', 'Monk', 2)
    .take('m1')
    .level('Bia', 'Monk', 80)
    .take(DOWSING)
    // Either of them may have come in: neither a level nor a point says who.
    .entered()
    .take(FOG)
  await writeFile(log, both.text())
  const desk = await open()
  expect(heard(desk).map(([who]) => who)).toEqual(['witch', 'monk', null])
  await writeFile(log, both.level('Ana', 'Witch', 71).text())
  await desk.look(true)
  expect(heard(desk).map(([who]) => who)).toEqual(['witch', 'monk', 'witch'])
})

it('never gives them to one still in the campaign', async () => {
  const both = ana()
    .entered()
    .level('Bia', 'Monk', 2)
    .take('m1')
    .level('Bia', 'Monk', 20)
    .take(LATTICE)
  await writeFile(log, both.text())
  const desk = await open()
  expect(desk.state().className).toBe('monk')
  expect(heard(desk).map(([who]) => who)).toEqual([null])
})

it('takes none from what people write, nor keeps a word of it', async () => {
  const chat = (words: string): string =>
    `2026/12/02 00:00:00 1234567 2caa1afc [INFO Client 4242] ${words}\r\n`
  const line = `Successfully allocated passive skill id: ${LATTICE}, name: Pretend`
  const said = ['#Rui: ', '@From Rui: ', '@De Rui: ', '&Rui: ', ': '].map((who) => chat(who + line))
  await writeFile(log, ana().text() + said.join(''))
  await open(async () => null)
  // Also where the whole log is read again for them.
  expect((await open()).state().atlas).toBeUndefined()
  expect(JSON.stringify(await kept())).not.toMatch(/Rui|Pretend|Essences/)
})

it('looks once for an Atlas that does not say how the log calls its points, and again after a failure', async () => {
  await writeFile(log, ana().take(LATTICE).text())
  const answers = [undefined, null, IDS]
  let reads = 0
  const desk = await open(idsOnce(async () => answers[reads++]))
  for (const _look of [1, 2, 3]) {
    await desk.look(true)
  }
  expect(reads).toBe(2)
})
