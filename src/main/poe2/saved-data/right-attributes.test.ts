import type * as FilePromises from 'node:fs/promises'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { BroughtBuilds } from '../build/brought-builds'
import { Poe2BuildStore } from '../build/build-store'
import { GAME } from '../build/pretend-game.test-support'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { POE2_PLANS_FILE, PlanShelf } from '../plan/plan-shelf'
import { SwapHistory } from '../swap/swap-history'
import { rightAttributes } from './right-attributes'
import { listCopies } from './safe-copies'
import { otherBuildsFiles } from './saved-files'

const HERO = '2026/01/02 03:04:05/77'
/** The end of the file that cannot be put in its place. */
const held = vi.hoisted(() => ({ end: '' }))
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FilePromises>()
  return {
    ...real,
    rename: (from: string, to: string) =>
      held.end && to.endsWith(held.end)
        ? Promise.reject(Object.assign(new Error('pretend'), { code: 'EIO' }))
        : real.rename(from, to)
  }
})

/** As Maxroll writes it: the next point's is blue, and this one's is green. */
const NOTE =
  '<b>{<m>{Allocation Step #14}}\r\n<s>{- }<i>{<s>{Next node: Attribute (<rgb(162, 207, 251)>{Attribute})}}\r\n\r\n<b>{<m>{Option:}}\r\n<s>{<rgb(134, 189, 163)>{Attribute} is recommended}'
const guide = (name: string, note = NOTE): string =>
  JSON.stringify({
    name,
    ascendancy: 'Witch3',
    passives: ['p1', 'p2', 'p3', 'p4', { id: 'p5', additional_text: note }, 'a1']
  })

let root = ''
let store: Poe2BuildStore
const open = (): Poe2BuildStore => {
  let count = 0
  return (store = new Poe2BuildStore({
    userDataDir: root,
    plannerData: async () => GAME,
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, (count += 1))).toISOString()
  }))
}
const again = async (): Promise<void> => {
  await rightAttributes({
    folder: root,
    version: '0.6.1',
    game: async () => GAME,
    since: new Date()
  })
  open()
}
beforeEach(async () => {
  held.end = ''
  root = await mkdtemp(path.join(tmpdir(), 'poe2-attributes-'))
  open()
})
afterEach(() => rm(root, { recursive: true, force: true }))

const buildFiles = async (): Promise<string[]> =>
  [
    'poe2-build.json',
    ...(await otherBuildsFiles(root)).filter((at) => at.endsWith('build.json'))
  ].map((file) => path.join(root, file))
const GIVEN = '<AttributeOverride strNodes="" dexNodes="5" intNodes=""/>'
const NOT_GIVEN = '<AttributeOverride strNodes="" dexNodes="" intNodes=""/>'

/** The files as 0.6.0 left them: that note said nothing to it. */
async function asBefore(change: (raw: Record<string, unknown>) => void = () => {}): Promise<void> {
  for (const file of await buildFiles()) {
    const raw = JSON.parse(await readFile(file, 'utf8'))
    delete raw.notesRead
    raw.xml = raw.xml.replaceAll(GIVEN, NOT_GIVEN)
    raw.sets.trees = raw.sets.trees.map((tree: object) => ({
      ...tree,
      attributeOverrides: { str: [], dex: [], int: [] }
    }))
    raw.source.plan.attributesUnsaid = 1
    change(raw)
    await writeFile(file, JSON.stringify(raw))
  }
}
const chosen = ({ sets }: Poe2Build) => sets.trees.map((tree) => tree.attributeOverrides)
const DEX = { str: [], dex: [5], int: [] }

it('puts the attribute in every kept build, once, with a copy, and nothing else changes', async () => {
  await store.importText(guide('One'), 'One.build')
  await store.edits.linkCharacter(HERO, 'first')
  await store.edits.rename('first', 'Mine')
  await store.importText(guide('Two'), 'Two.build')
  const kept = await store.listKept()
  const right = await Promise.all(kept.map(({ id }) => store.openKept(id)))
  expect(right.map((one) => chosen(one!.build))).toEqual([[DEX], [DEX]])
  await asBefore()
  open()
  expect(chosen((await store.getCurrent())!)).toEqual([{ str: [], dex: [], int: [] }])

  await again()
  expect(await store.listKept()).toEqual(kept)
  expect(await Promise.all(kept.map(({ id }) => store.openKept(id)))).toEqual(right)
  expect(kept.map(({ label, characters }) => [label, characters])).toContainEqual(['Mine', [HERO]])
  const [copy, ...others] = await listCopies(root)
  expect(others).toEqual([])
  const copied = path.join(root, 'poe2-safe', 'copies', copy!, 'poe2-build.json')
  expect(JSON.parse(await readFile(copied, 'utf8')).xml).toContain(NOT_GIVEN)

  const files = await buildFiles()
  const times = () => Promise.all(files.map(async (file) => (await stat(file)).mtimeMs))
  const before = await times()
  await again()
  expect(await times()).toEqual(before)
  expect(await listCopies(root)).toEqual([copy])
})

it('leaves as it is, and opens, a build without the text it came from', async () => {
  await store.importText(guide('One'), 'One.build')
  await asBefore((raw) => delete raw.partFiles)
  const [file] = await buildFiles()
  const was = JSON.parse(await readFile(file!, 'utf8'))
  await again()
  const { notesRead: _read, ...is } = JSON.parse(await readFile(file!, 'utf8'))
  expect(is).toEqual(was)
  expect((await store.getSaved())?.xml).toBe(was.xml)
})

it('finds in what the guide gave the text of a build kept without one', async () => {
  await store.importText(guide('One'), 'One.build')
  const right = await store.getSaved()
  const brought = new BroughtBuilds(root, async () => GAME)
  await brought.add({ fileName: 'One.build', site: 'maxroll.gg', text: guide('One') })
  await asBefore((raw) => delete raw.partFiles)
  await again()
  expect(await store.getSaved()).toMatchObject({ xml: right!.xml, build: right!.build })
})

it('keeps what the person chose in a swap', async () => {
  await store.importText(guide('One'), 'One.build')
  const mine = '<AttributeOverride strNodes="5" dexNodes="" intNodes=""/>'
  await asBefore((raw) => {
    raw.xml = String(raw.xml).replaceAll(NOT_GIVEN, mine)
  })
  await again()
  expect((await store.getSaved())?.xml).toContain(mine)
})

const everyText = async (): Promise<string[]> =>
  Promise.all(
    [...(await buildFiles()), ...(await otherBuildsFiles(root)).map((at) => path.join(root, at))]
      .concat(path.join(root, 'poe2-build-swaps.json'))
      .map((file) => readFile(file, 'utf8').catch(() => ''))
  )
/** One accepted swap over the guide's build, as 0.6.0 left it. */
async function swappedBefore(change?: Parameters<typeof asBefore>[0]): Promise<string> {
  await store.importText(guide('One'), 'One.build')
  await asBefore(change)
  open()
  const { xml, build } = (await store.getSaved())!
  const after = xml!.replace('<Spec ', '<Spec note="changed" ')
  const history = new SwapHistory(() => store.folder())
  const swap = { id: 's', card: { out: [], in: [] } as never, after: fingerprintXml(after) }
  await store.saveOver(xml!, build, after, () => history.keep(swap, { xml: xml!, build }))
  await asBefore(change)
  open()
  return after
}

it('changes nothing of a build, nor the way back of its swaps, when one of its files is held', async () => {
  const after = await swappedBefore()
  const before = await everyText()
  held.end = `${path.basename(root)}${path.sep}poe2-build.json`
  await again()
  held.end = ''
  expect(await everyText()).toEqual(before)
  expect(await new SwapHistory(root).behind(after)).toHaveLength(1)
  await again()
  const now = (await store.getSaved())!
  expect(now.xml).toContain(GIVEN)
  expect(await new SwapHistory(root).behind(now.xml!)).toHaveLength(1)
})

it('still puts right, later, a build that a swap changed after an opening that could not', async () => {
  await swappedBefore()
  const { xml, build } = (await store.getSaved())!
  await store.saveOver(xml!, build, xml!.replace('"changed"', '"twice"'), async () => {})
  await again()
  for (const file of await buildFiles()) {
    expect(JSON.parse(await readFile(file, 'utf8')).xml).toContain(GIVEN)
  }
})

it('gives a build with swaps and no text of its own the one its original came from', async () => {
  await swappedBefore((raw) => delete raw.partFiles)
  const brought = new BroughtBuilds(root, async () => GAME)
  await brought.add({ fileName: 'One.build', site: 'maxroll.gg', text: guide('One') })
  await again()
  expect((await store.getSaved())?.xml).toContain(GIVEN)
  expect((await store.getSaved())?.xml).toContain('note="changed"')
})

it('does not read a path by the text of a newer version of the guide', async () => {
  await swappedBefore()
  const [own, original] = await buildFiles()
  const raw = JSON.parse(await readFile(own!, 'utf8'))
  delete raw.partFiles
  raw.xml = raw.xml.replaceAll('Level 1-100', 'Level 1-90')
  raw.sets.trees = raw.sets.trees.map((tree: object) => ({ ...tree, title: 'Level 1-90' }))
  await writeFile(own!, JSON.stringify(raw))
  await again()
  expect(JSON.parse(await readFile(own!, 'utf8')).xml).toBe(raw.xml)
  expect(JSON.parse(await readFile(original!, 'utf8')).xml).toContain(GIVEN)
})

it('keeps the swaps, their way back, the paths and the plans of the build', async () => {
  await store.importText(guide('One'), 'One.build')
  const { xml: first, build } = (await store.getSaved())!
  const before = first!
  const after = before.replace('<Spec ', '<Spec note="changed" ')
  const card = { out: [], in: [] } as never
  const history = () => new SwapHistory(() => store.folder())
  await store.saveOver(before, build, after, () =>
    history().keep({ id: 's', card, after: fingerprintXml(after) }, { xml: before, build })
  )
  const note = { name: 'Way', kind: 'path', kept: true, at: '2026-01-01', since: null } as const
  await store.inTurn(() =>
    store.paths.create(
      'first',
      { build, xml: before.replace('<Spec ', '<Spec note="way" ') },
      { ...note, over: fingerprintXml(before), before: null, after: null }
    )
  )
  const folder = await store.folder()
  await new PlanShelf(folder).keep(
    {
      id: 'p',
      stopped: null,
      base: fingerprintXml(after),
      steps: [{ card, xml: after, reading: {} as never }],
      hidden: 0
    },
    async () => () => true
  )
  const beside = (await otherBuildsFiles(root)).filter((at) => !at.endsWith('build.json'))
  const all = [...new Set([...beside, 'poe2-build-swaps.json', POE2_PLANS_FILE])].map((at) =>
    path.join(root, at)
  )
  const read = () =>
    Promise.all(
      all.map(async (file) => {
        const text = await readFile(file, 'utf8').catch(() => null)
        return text === null ? null : JSON.parse(text)
      })
    )
  const right = await read()
  expect(right.filter(Boolean).length).toBeGreaterThanOrEqual(3)

  const older = (text: string): string => text.replaceAll(GIVEN, NOT_GIVEN)
  const texts = [before, after, before.replace('<Spec ', '<Spec note="way" ')]
  for (const file of all) {
    let text = await readFile(file, 'utf8').catch(() => '')
    for (const one of texts) {
      text = text
        .replaceAll(JSON.stringify(one), JSON.stringify(older(one)))
        .replaceAll(fingerprintXml(one), fingerprintXml(older(one)))
    }
    if (text) {
      await writeFile(
        file,
        text
          .replaceAll('"dex":[5]', '"dex":[]')
          .replaceAll('"attributesUnsaid":0', '"attributesUnsaid":1')
      )
    }
  }
  await asBefore()
  expect(await read()).not.toEqual(right)

  await again()
  expect(await read()).toEqual(right)
  const now = (await store.getSaved())!
  expect(now.xml).toBe(after)
  expect((await history().behind(now.xml!)).map(({ earlier }) => earlier)).toEqual([
    { xml: before, build }
  ])
})
