import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ChosenPart, Poe2Build } from '../../../shared/poe2/build'
import { buildOwner } from '../../../shared/poe2/build/build-owner'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { nextPhaseChange } from '../../../shared/poe2/live/phase-change'
import { PathDesk } from '../paths/path-desk'
import { PRISTINE } from '../paths/path-files'
import { SwapHistory } from '../swap/swap-history'
import { BroughtBuilds } from './brought-builds'
import { Poe2BuildStore } from './build-store'
import { buildsInZip } from './build-zip'
import { folderOfBuild } from './kept-list'
import { factsOfText, guideOfPage } from './part-files'
import { joinRequestIn, PartsDesk } from './parts-desk'
import { CONTAGION, GAME, SWIFT } from './pretend-game.test-support'

const GUIDE = 'maxroll.gg/poe2/build-guides/pretend-lich'
const HERO = '2026/01/02 03:04:05/77'
const early = JSON.stringify({
  name: 'Early (level 1)',
  passives: ['p1', 'p2'],
  skills: [{ id: CONTAGION, additional_text: 'Somebody wrote this' }]
})
const late = JSON.stringify({
  name: 'Late Lv.55+',
  ascendancy: 'Witch3',
  passives: ['p1', 'p2', 'p3', { id: 'p5', additional_text: '<str>Strength</str>' }, 'a1'],
  skills: [{ id: CONTAGION, support_skills: [{ id: SWIFT, level_interval: [60, 100] }] }],
  inventory_slots: [{ inventory_id: 'Helm1', unique_name: 'Abyssus' }]
})
const other = JSON.stringify({ name: 'Slam', passives: ['w1', 'w2'], skills: [CONTAGION] })

let folder = ''
let store: Poe2BuildStore
let brought: BroughtBuilds
let desk: PartsDesk
let count = 0

function open(): void {
  const game = async () => GAME
  store = new Poe2BuildStore({
    userDataDir: folder,
    plannerData: game,
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, (count += 1))).toISOString()
  })
  brought = new BroughtBuilds(folder, game, () => (count += 1))
  desk = new PartsDesk({ store, brought, history: new SwapHistory(() => store.folder()), game })
}
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-parts-'))
  open()
})
afterEach(() => rm(folder, { recursive: true, force: true }))

const came = (text: string, name: string): Promise<string> =>
  brought.add({ fileName: `${name}.build`, site: 'maxroll.gg', guide: GUIDE, text })
const at = (id: string, level: number, used = true): ChosenPart => ({ id, level, by: 'name', used })
const stagesOf = ({ sets }: Poe2Build) => sets.trees.map(({ title, nodes }) => [title, nodes])
const only = async () => {
  const [kept, ...others] = await store.listKept()
  expect(others).toEqual([])
  return kept!
}
async function joined(request: Parameters<PartsDesk['join']>[0]): Promise<Poe2Build> {
  const result = await desk.join(request)
  if (!('build' in result)) {
    throw new Error('not joined')
  }
  return result.build
}

it('makes one build of the files of a guide, which opens the same another day', async () => {
  const parts = [at(await came(late, 'Late'), 55), at(await came(early, 'Early'), 1)]
  const build = await joined({ into: null, parts, drop: [], withoutSwaps: false })
  expect(stagesOf(build).map(([title]) => title)).toContain('Level 1-54')
  expect(await only()).toMatchObject({
    name: 'Pretend Lich',
    ascendancy: 'Lich',
    guide: GUIDE,
    parts: [
      { name: 'Early (level 1)', level: 1 },
      { name: 'Late Lv.55+', level: 55 }
    ]
  })
  open()
  expect(await store.getCurrent()).toEqual(build)
  expect((await desk.partsOf('first')).map(({ level }) => level)).toEqual([1, 55])
})

it('says what the next phase changes, and nothing once it began', async () => {
  const start = JSON.stringify({
    passives: ['p1', 'p2', 'p3', 'p4'],
    skills: [{ id: CONTAGION, support_skills: [SWIFT] }]
  })
  const parts = [at(await came(start, 'Start'), 1), at(await came(late, 'Late'), 55)]
  const build = await joined({ into: null, parts, drop: [], withoutSwaps: false })
  expect(nextPhaseChange(build, 53)).toMatchObject({
    part: { level: 55, name: 'Late Lv.55+' },
    back: 1,
    taken: 2,
    gemsIn: [],
    gemsOut: ['Swift Affliction'],
    piecesIn: ['Abyssus'],
    piecesOut: []
  })
  expect(nextPhaseChange(build, 55)).toBeNull()
})

it('takes one phase in, moves it and takes it out, and stays the same build', async () => {
  const [first, second] = [await came(early, 'Early'), await came(late, 'Late')]
  const { fileName, text } = await brought.read(first)
  const alone = await store.importText(text, fileName, { site: 'maxroll.gg', guide: GUIDE })
  await store.edits.linkCharacter(HERO, 'first')
  await store.edits.rename('first', 'Mine')
  const [part] = await desk.partsOf('first')
  const both = await joined({
    into: 'first',
    parts: [at(part!.id, 1), at(second, 55)],
    drop: [],
    withoutSwaps: false
  })
  const same = { importedAt: alone.source.importedAt, fileName: 'Early.build' }
  expect(both.source).toMatchObject(same)
  // Without the file that came: the build has its own.
  await rm(path.join(folder, 'poe2-brought-builds'), { recursive: true })
  const moved = await joined({
    into: 'first',
    parts: [at(part!.id, 1), at(second, 40)],
    drop: [],
    withoutSwaps: false
  })
  expect(stagesOf(moved).map(([title]) => title)).toContain('Level 1-39')
  const out = await joined({
    into: 'first',
    parts: [at(part!.id, 1)],
    drop: [],
    withoutSwaps: false
  })
  expect(out.source).toMatchObject(same)
  expect(stagesOf(out)).toEqual(stagesOf(alone))
  expect(await only()).toMatchObject({ characters: [HERO], label: 'Mine' })
})

it('joins what an older version kept apart, without the files it did not keep', async () => {
  await store.importText(early, 'Early.build', { site: 'maxroll.gg' })
  const first = await store.importText(late, 'Late.build', { site: 'maxroll.gg' })
  const kept = await store.listKept()
  for (const { id } of kept) {
    const file = path.join(folderOfBuild(folder, id), 'poe2-build.json')
    const { partFiles, ...old } = JSON.parse(await readFile(file, 'utf8'))
    expect(partFiles).toHaveLength(1)
    const { parts: _p, reach: _r, title: _t, ...source } = old.source
    await writeFile(file, JSON.stringify({ ...old, source }))
  }
  open()
  const [late1, early1] = kept.map(({ id }) => id)
  await store.edits.linkCharacter(HERO, early1!)
  const facts = [...(await desk.partsOf(early1!)), ...(await desk.partsOf(late1!))]
  expect(facts).toMatchObject([
    { name: 'Early', className: null, points: 2 },
    { name: 'Late', ascendancy: 'Lich', points: 4 }
  ])
  const build = await joined({
    into: late1!,
    parts: [at(facts[0]!.id, 1), at(facts[1]!.id, 55)],
    drop: [early1!],
    withoutSwaps: false
  })
  expect(await only()).toMatchObject({ id: late1, characters: [HERO] })
  // The end is just as the file had it: the gems, the piece and the attribute of the point.
  const last = (from: Poe2Build) => {
    const { trees, skills, items } = from.sets
    return [trees, skills, items].map((all) => {
      const { id: _id, index: _index, ...rest } = { id: '', index: 0, ...all.at(-1) }
      return rest
    })
  }
  expect(last(build)).toEqual(last(first))
  expect(
    build.source.kind === 'planner' && build.source.plan.notes.map(({ text }) => text)
  ).toEqual(expect.arrayContaining(['Somebody wrote this']))
})

it('never mixes classes, nor picks between two of the same level', async () => {
  const [lich, slam] = [await came(late, 'Late'), await came(other, 'Slam')]
  const join = (parts: ChosenPart[]) =>
    desk.join({ into: null, parts, drop: [], withoutSwaps: true })
  await expect(join([at(lich, 55), at(slam, 1)])).rejects.toThrow(/bad-file/)
  await expect(join([at(lich, 55), at(await came(early, 'Early'), 55)])).rejects.toThrow(/bad-file/)
  expect(await store.listKept()).toEqual([])
  await join([at(lich, 55), at(await came(early, 'Early'), 55, false)])
  expect((await only()).parts.map(({ used }) => used)).toEqual([true, false])
})

const swapped = (xml: string): string => xml.replace('<Spec ', '<Spec note="changed" ')
/** Accepts a swap in the build on the screens. */
async function swap(): Promise<string> {
  const { xml: before, build } = (await store.getSaved())!
  const xml = swapped(before!)
  const card = { out: [], in: [] } as never
  const kept = { id: 's', card, after: fingerprintXml(xml) }
  const keep = () => new SwapHistory(() => store.folder()).keep(kept, { xml: before!, build })
  await store.saveOver(before!, build, xml, keep)
  return xml
}

it('keeps an accepted swap as a path when the phases change', async () => {
  await store.importText(early, 'Early.build')
  const { id: mine } = await only()
  const xml = await swap()
  const [part] = await desk.partsOf(mine)
  const parts = [at(part!.id, 1), at(await came(late, 'Late'), 55)]
  await joined({ into: mine, parts, drop: [], withoutSwaps: false })
  const paths = new PathDesk({ store, measure: null, changed: () => {} })
  const [original, path, ...none] = await paths.list(mine)
  expect([original?.current, path?.kind, none]).toEqual([true, 'swaps', []])
  expect((await store.paths.read(mine, path!.id))?.xml).toBe(xml)
  expect((await only()).parts).toHaveLength(2)
})

it('changes the phases of a build whose path is in use, and of one swapped before there were paths', async () => {
  await store.importText(early, 'Early.build')
  const { id: mine } = await only()
  const lateId = await came(late, 'Late')
  const [first] = await desk.partsOf(mine)
  const parts = [at(first!.id, 1), at(lateId, 55)]
  await joined({ into: mine, parts, drop: [], withoutSwaps: false })
  const names = async () => (await desk.partsOf(mine)).map(({ name, level }) => [name, level])
  const both = await names()
  expect(both).toHaveLength(2)

  const paths = new PathDesk({ store, measure: null, changed: () => {} })
  const { xml, build } = (await store.getSaved())!
  const [, phase] = phasesOf(build)
  // Another point only in the last phase.
  const at55 = xml!.lastIndexOf(' nodes="') + ' nodes="'.length
  const offered = await paths.offer({
    name: 'Mine',
    xml: `${xml!.slice(0, at55)}999,${xml!.slice(at55)}`,
    over: { xml: xml! },
    since: phase!.key,
    before: null,
    after: null
  })
  expect(offered).toMatchObject({ ok: true })
  await paths.use(mine, 'id' in offered ? offered.id : '')
  expect((await paths.list(mine))[1]).toMatchObject({ current: true, since: { level: 55 } })
  expect(await names()).toEqual(both)
  await joined({
    into: mine,
    parts: [at(first!.id, 1), at(lateId, 60)],
    drop: [],
    withoutSwaps: false
  })
  expect((await names()).at(-1)?.[1]).toBe(60)
  expect((await paths.list(mine)).map(({ name }) => name)).toEqual(['', 'Mine'])

  // As 0.4.5 leaves it: the swap in the build's own place, with its phases, and no path.
  await swap()
  await rm(store.paths.folder(mine, PRISTINE), { recursive: true })
  open()
  expect((await names()).at(-1)?.[1]).toBe(60)
  expect((await store.inTurn(() => store.paths.roots(mine)))?.original.files).toHaveLength(2)
})

it('leaves in the list a build with a path of the person when its file goes into another', async () => {
  await store.importText(early, 'Early.build')
  const { id: mine } = await only()
  await store.importText(late, 'Late.build')
  const other = (await store.listKept()).find(({ id }) => id !== mine)!.id
  const { xml, build } = (await store.openKept(other)) as { xml: string; build: Poe2Build }
  const note = { name: 'Mine', kind: 'path', kept: true, at: '2026-01-01', since: null } as const
  await store.inTurn(() =>
    store.paths.create(other, { build, xml }, { ...note, over: '', before: null, after: null })
  )
  const [one, two] = [(await desk.partsOf(mine))[0]!, (await desk.partsOf(other))[0]!]
  const parts = [at(one.id, 1), at(two.id, 55)]
  await joined({ into: mine, parts, drop: [other], withoutSwaps: false })
  expect((await store.listKept()).map(({ id }) => id).toSorted()).toEqual([mine, other].toSorted())
})

it('asks before losing an accepted swap of a build that leaves the list', async () => {
  await store.importText(early, 'Early.build')
  const { id: mine } = await only()
  await store.importText(late, 'Late.build')
  await swap()
  const other = (await store.listKept()).find(({ id }) => id !== mine)!.id
  const [one, two] = [(await desk.partsOf(mine))[0]!, (await desk.partsOf(other))[0]!]
  const request = { into: mine, parts: [at(one.id, 1), at(two.id, 55)], drop: [other] }
  expect(await desk.join({ ...request, withoutSwaps: false })).toEqual({ swaps: 1 })
  expect(await store.listKept()).toHaveLength(2)
  expect(await desk.join({ ...request, withoutSwaps: true })).toHaveProperty('build')
  expect((await only()).id).toBe(mine)
})

it('never puts a file alone in the place of a build with several phases', async () => {
  const [first, second] = [await came(early, 'Early'), await came(late, 'Late')]
  await store.importText(late, 'Late.build')
  await desk.join({
    into: 'first',
    parts: [at(first, 1), at(second, 55)],
    drop: [],
    withoutSwaps: true
  })
  await store.importText(late, 'Late.build')
  expect((await store.listKept()).map(({ parts }) => parts.length)).toEqual([1, 2])
})

it('opens a zip with only what is a build in it', async () => {
  const zip = zipSync({
    'Guide/Early.build': strToU8(early),
    '__MACOSX/Guide/._Early.build': strToU8('x'),
    'read me.txt': strToU8('hi'),
    'big.build': new Uint8Array(1024 * 1024 + 1)
  })
  expect(buildsInZip(zip)).toEqual({ files: [{ fileName: 'Early.build', text: early }], left: 1 })
  const kept = await desk.keep([
    { fileName: 'all.zip', bytes: zip },
    { fileName: 'broken.zip', bytes: strToU8('no') },
    { fileName: 'Late.build', bytes: strToU8(late) },
    { fileName: 'other.exe', bytes: strToU8(late) }
  ])
  expect(kept.out).toHaveLength(3)
  expect(kept.out).toMatchObject([
    { name: 'all.zip', why: 'zip' },
    { name: 'broken.zip', why: 'broken' },
    { name: 'other.exe', why: 'not-build' }
  ])
  expect((await brought.list()).map(({ id }) => id).toSorted()).toEqual([...kept.ids].toSorted())
})

it('stops at once at a file that says it is small and is not', () => {
  const huge = Buffer.alloc(64 * 1024 * 1024, 32)
  const zip = zipSync({ 'a.build': strToU8('0123456789'), 'b.build': strToU8(early) }, { level: 0 })
  const bytes = Buffer.from(zip)
  const packed = deflateRawSync(huge)
  // The first file becomes the packed one, and goes on saying it has ten bytes.
  const head = 30 + 'a.build'.length
  const grown = Buffer.concat([bytes.subarray(0, head), packed, bytes.subarray(head + 10)])
  const by = packed.length - 10
  const end = grown.length - 22
  grown.writeUInt16LE(8, 8)
  grown.writeUInt32LE(packed.length, 18)
  const list = bytes.readUInt32LE(bytes.length - 6) + by
  grown.writeUInt32LE(list, end + 16)
  grown.writeUInt16LE(8, list + 10)
  grown.writeUInt32LE(packed.length, list + 20)
  const second = list + 46 + 'a.build'.length
  grown.writeUInt32LE(grown.readUInt32LE(second + 42) + by, second + 42)
  expect(buildsInZip(grown)).toEqual({ files: [{ fileName: 'b.build', text: early }], left: 1 })
  for (const cut of [10, 40, 200]) {
    expect(() => buildsInZip(zip.subarray(0, zip.length - cut))).toThrow(/bad-file/)
  }
})

it('says when a zip has more files than it takes', async () => {
  const many = Object.fromEntries(
    Array.from({ length: 13 }, (_, at) => [
      `${at}.build`,
      strToU8(JSON.stringify({ name: `Phase ${at}`, passives: ['p1'] }))
    ])
  )
  const kept = await desk.keep([{ fileName: 'all.zip', bytes: zipSync(many) }])
  expect(kept.ids).toHaveLength(10)
  expect(kept.out).toEqual([{ name: 'all.zip', why: 'zip' }])
})

it('keeps one of the same file twice, and the guide it is of', async () => {
  const first = await came(early, 'Early')
  const kept = await desk.keep([
    { fileName: 'Early.build', bytes: strToU8(early) },
    { fileName: 'Early (1).build', bytes: strToU8(early) }
  ])
  expect(kept.ids).toHaveLength(1)
  expect(kept.ids).not.toContain(first)
  expect(await brought.list()).toMatchObject([
    { id: kept.ids[0], guide: GUIDE, site: 'maxroll.gg' }
  ])
})

it('does not say it failed when only a build that is inside it could not leave', async () => {
  await store.importText(early, 'Early.build')
  await store.importText(late, 'Late.build')
  const [into, inside] = (await store.listKept()).map(({ id }) => id)
  const facts = [...(await desk.partsOf(inside!)), ...(await desk.partsOf(into!))]
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(store, 'remove').mockRejectedValue(new Error('EBUSY'))
  const build = await joined({
    into: into!,
    parts: [at(facts[0]!.id, 1), at(facts[1]!.id, 55)],
    drop: [inside!],
    withoutSwaps: false
  })
  expect(build.source.kind === 'planner' && build.source.parts).toHaveLength(2)
  quiet.mockRestore()
})

it('goes on being the same build when it came as text, with no name of a file', async () => {
  const alone = await store.importCode(late)
  const [part] = await desk.partsOf('first')
  const both = await joined({
    into: 'first',
    parts: [at(await came(early, 'Early'), 1), at(part!.id, 55)],
    drop: [],
    withoutSwaps: false
  })
  // Its conversation and its Atlas are found by this.
  expect(buildOwner(both).key).toBe(buildOwner(alone).key)
})

it('calls a build by the phase left in it, and brings the one taken out beside it', async () => {
  await store.importText(early, 'Early.build')
  const [first] = await desk.partsOf('first')
  const second = await came(late, 'Late')
  const request = { into: 'first', drop: [], withoutSwaps: false }
  await joined({ ...request, parts: [at(first!.id, 1), at(second, 55)] })
  await joined({ ...request, parts: [at(second, 55)] })
  expect(await only()).toMatchObject({ name: 'Late' })
  await store.importText(early, 'Early.build')
  expect((await store.listKept()).map(({ name }) => name)).toEqual(['Early', 'Late'])
})

it('takes from the window only ids and levels', () => {
  const fine = { into: null, parts: [at('a', 1)], drop: [], withoutSwaps: false }
  expect(joinRequestIn(fine)).toEqual(fine)
  for (const parts of [[], [at('a', 0)], [at('a', 101)], [at('a', 1), at('a', 2)], [{ id: 1 }]]) {
    expect(joinRequestIn({ ...fine, parts })).toBeUndefined()
  }
  expect(joinRequestIn({ ...fine, into: 3 })).toBeUndefined()
  expect(joinRequestIn(null)).toBeUndefined()
})

it('knows a page of a site however it was opened', () => {
  expect(guideOfPage('https://www.maxroll.gg/poe2/guide/?x=1#gear')).toBe('maxroll.gg/poe2/guide')
  expect(guideOfPage('https://maxroll.gg/')).toBe('')
  expect(guideOfPage('no page')).toBe('')
})

it('never puts a phase in the place of a build whose own file nobody can make again', async () => {
  // As a version before the gems were kept left it, from a file picked by the person.
  const { source, ...before } = await store.importText(early, 'Early.build')
  if (source.kind !== 'planner') {
    throw new Error('not of the planner')
  }
  const { gems: _, ...plan } = source.plan
  const { xml } = (await store.getSaved())!
  const place = path.join(folderOfBuild(folder, 'first'), 'poe2-build.json')
  await writeFile(place, JSON.stringify({ ...before, source: { ...source, plan }, xml }))
  open()
  expect(await desk.partsOf('first')).toEqual([])
  const kept = await store.getCurrent()
  const parts = [at(await came(late, 'Late'), 55)]
  const request = { into: 'first', parts, drop: [], withoutSwaps: false }
  await expect(desk.join(request)).rejects.toMatchObject({ code: 'bad-file' })
  expect(await store.getCurrent()).toEqual(kept)
})

const PLAIN = JSON.stringify({ passives: ['p1', 'p2'], skills: [CONTAGION] })
const FULLER = JSON.stringify({ passives: ['p1', 'p2', 'p3'], skills: [CONTAGION] })

it.each([
  ['Build (1).build', 'Build (1)'],
  ['Build.build', 'Build (2)']
])('keeps the one before, with its progress, when %s is brought as another', async (file, name) => {
  const first = await store.importText(PLAIN, 'Build.build')
  const stage = { itemSetId: '1', skillSetId: '1', weaponSet: 1, treeIndex: 1 } as const
  await store.edits.keepStage(first.source.importedAt, stage)
  await store.edits.keepMarked(first.source.importedAt, [1, 2])
  const second = await store.importText(FULLER, file, { into: null })
  expect(second.source.importedAt).not.toBe(first.source.importedAt)

  open()
  const kept = await store.listKept()
  expect(kept.map((one) => [one.label || one.name, one.stage, one.marked])).toEqual([
    [name, null, null],
    ['Build', stage, [1, 2]]
  ])
  expect(await store.use(kept[1]!.id)).toEqual(first)
})

it('keeps a build that goes to the end beside another with its name, and what they said of it', async () => {
  const first = await store.importText(PLAIN, 'Build.build')
  await store.edits.keepMarked(first.source.importedAt, [1, 2])
  const [part] = await desk.partsOf('first')
  await joined({ into: 'first', parts: [at(part!.id, 31)], drop: [], withoutSwaps: false })
  // The same file again: the level they gave it stays.
  await store.importText(PLAIN, 'Build.build')
  expect(await only()).toMatchObject({ parts: [{ level: 31 }], marked: [1, 2] })
  await store.importText(FULLER, 'Build.build')
  const kept = await store.listKept()
  expect(kept.map((one) => [one.label || one.name, one.marked])).toEqual([
    ['Build (2)', null],
    ['Build', [1, 2]]
  ])
})

it('never takes the place of one that is off the screens and only alike', async () => {
  const lich = await store.importText(PLAIN, 'Build.build')
  await store.importText(other, 'Slam.build')
  await store.importText(FULLER, 'Build (1).build')
  const kept = await store.listKept()
  expect(kept.map((one) => one.label || one.name)).toEqual(['Build (1)', 'Slam', 'Build'])
  expect(await store.use(kept[2]!.id)).toEqual(lich)
})

it('reads the guide a file names, and tells a copy of it from another version', () => {
  const link = 'https://maxroll.gg/poe2/build-guides/pretend-lich/'
  const facts = (text: object, fileName = 'x.build', guide = '') =>
    factsOfText({ id: 'x', fileName, guide, text: JSON.stringify(text) }, GAME)
  const phase = { name: 'Act 4', link, passives: ['p1', 'p2'], skills: [CONTAGION] }
  const one = facts(phase)
  expect(one.guide).toBe(GUIDE)
  expect(facts({ ...phase, link: 'www.maxroll.gg/poe2/build-guides/pretend-lich' }).guide).toBe(
    GUIDE
  )
  expect(facts({ ...phase, link: 'javascript:alert(1)' }).guide).toBe('')
  expect(facts(phase, 'x.build', 'mobalytics.gg/other').guide).toBe('mobalytics.gg/other')
  // The same content under another name, and as many points spent elsewhere.
  expect(facts({ ...phase, name: 'Ato 4', link: '' }, 'y.build').mark).toBe(one.mark)
  const changed = facts({ ...phase, passives: ['p1', 'p3'] })
  expect(changed.points).toBe(one.points)
  expect(changed.mark).not.toBe(one.mark)
})
