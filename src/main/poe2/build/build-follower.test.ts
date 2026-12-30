import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  utimes,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MOST_KEPT_BUILDS } from '../../../shared/poe2/build'
import type { FollowState } from '../../../shared/poe2/followed-build'
import type { SwapRequest } from '../../../shared/poe2/swap'
import { SwapDesk } from '../swap/swap-desk'
import { POE2_SWAPS_FILE, SwapHistory } from '../swap/swap-history'
import {
  PRETEND_SUPPORTS,
  PRETEND_TREE,
  PRETEND_XML,
  pretendEngine
} from '../swap/swap-pretend.test-support'
import { BuildFollower } from './build-follower'
import { Poe2BuildStore } from './build-store'
import { MAX_POB_XML_BYTES } from './build-limits'
import { POE2_FOLLOW_FILE } from './follow-file'
import { othersLetGo } from './let-go'

const PACE = { look: 20, settle: 40, gone: 120, damaged: 200, away: 30, read: 2000 }
const RING =
  'Item Class: Rings\r\nRarity: Rare\r\nNew Loop\r\nSapphire Ring\r\n--------\r\n+55 to maximum Life'
const SUPPORT: SwapRequest = {
  id: 'local:chat/support',
  suggestion: {
    kind: 'support',
    skill: 'contagion',
    remove: 'Swift Affliction I',
    add: 'magnified area ii'
  },
  itemText: null,
  attribute: null,
  calculate: true
}
const RING_SWAP: SwapRequest = {
  ...SUPPORT,
  id: 'local:chat/ring',
  suggestion: { kind: 'item', slot: 'ring1' },
  itemText: RING
}

const RUNE = '<RuneSlot slotName="Helmet Rune #1" runeName="Iron Rune"/>'
const level = (value: number, xml = PRETEND_XML): string =>
  xml.replace('level="42"', `level="${value}"`)

let home: string
let data: string
let file: string
let store: Poe2BuildStore
let desk: SwapDesk
let follower: BuildFollower
let told: FollowState[]
let writes: number
/** Where a reading of the file under way stops, and goes on when the test says so. */
let midway: () => Promise<void>

function open(pace = PACE): void {
  told = []
  writes = 0
  midway = async () => {}
  store = new Poe2BuildStore({
    userDataDir: data,
    onChanged: () => void (writes += 1)
  })
  desk = new SwapDesk({
    store,
    engine: pretendEngine(),
    readSupports: async () => PRETEND_SUPPORTS,
    readTree: async () => PRETEND_TREE
  })
  const history = new SwapHistory(data)
  follower = new BuildFollower({
    store: store.original,
    behind: async (xml) => {
      await midway()
      return history.behind(xml)
    },
    changed: (state) => void told.push(state),
    pace
  })
}

async function bring(place = file, xml = PRETEND_XML): Promise<void> {
  await writeFile(place, xml)
  await follower.follow(place, await store.importText(xml, path.basename(place)), xml)
}

/** The first look at the file just brought is over: it gives the time of the reading once more. */
async function firstLook(): Promise<void> {
  const { readAt } = follower.state()
  await until((state) => state.readAt !== readAt)
}

const pause = (ms = 150): Promise<void> => new Promise((done) => setTimeout(done, ms))
const levelNow = async (): Promise<number | undefined> =>
  (await store.getCurrent())?.character.level
const until = (is: (state: FollowState) => boolean): Promise<FollowState> =>
  vi.waitFor(
    () => {
      const state = follower.state()
      expect(is(state)).toBe(true)
      return state
    },
    { timeout: 4000, interval: 10 }
  )
const news = async (): Promise<NonNullable<FollowState['news']>> =>
  (await until((state) => state.news !== null)).news!
const trouble = async (which: FollowState['trouble']): Promise<FollowState> =>
  until((state) => state.trouble === which)
const accept = async (swap: SwapRequest): Promise<void> => {
  await desk.check(swap)
  expect(await desk.accept(swap.id)).toMatchObject({ status: 'accepted' })
}
const reopen = (): void => {
  follower.close()
  open()
}

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'poe2-follow-'))
  data = path.join(home, 'data')
  await mkdir(data)
  await mkdir(path.join(home, 'Builds'))
  file = path.join(home, 'Builds', 'Minha Lich.xml')
  open()
  // That there is no build yet is told too, before or after the first import: it is no writing.
  await follower.get()
  writes = 0
})
afterEach(async () => {
  follower.close()
  await follower.get()
  await rm(home, { recursive: true, force: true })
})

describe('the file is saved', () => {
  it('has the new build ready, and changes nothing before it is taken', async () => {
    await bring()
    const imported = (await store.getCurrent())!.source
    await writeFile(file, level(43))
    const { id, missing } = await news()
    expect(missing).toEqual([])
    expect(await levelNow()).toBe(42)
    expect(await follower.take(id)).toBe('done')
    expect(await levelNow()).toBe(43)
    // The same import going on: the Atlas tied to it still is.
    expect((await store.getCurrent())!.source).toEqual(imported)
    expect((await follower.get()).news).toBeNull()
  })

  it('goes on in the same build, and the list has no other', async () => {
    await bring()
    const before = await store.getCurrent()
    for (const at of [43, 44]) {
      await writeFile(file, level(at))
      expect(await follower.take((await news()).id)).toBe('done')
    }
    expect((await store.getCurrent())?.source).toEqual(before!.source)
    expect((await store.listKept()).map((one) => one.level)).toEqual([44])
  })

  it('never says where the file is', async () => {
    await bring()
    await writeFile(file, level(43))
    await news()
    expect(JSON.stringify(told)).not.toContain(path.basename(home))
    expect(told.at(-1)?.file).toBe('Minha Lich.xml')
  })

  it('makes one change of many savings in a row', async () => {
    await bring()
    told = []
    for (const value of [43, 44, 45, 46, 47]) {
      await writeFile(file, level(value))
      await pause(15)
    }
    await follower.take((await news()).id)
    await pause()
    expect(await levelNow()).toBe(47)
    expect(writes).toBe(2)
    expect(new Set(told.flatMap(({ news: one }) => one?.id ?? [])).size).toBe(1)
  })

  it('waits for a file that is still being written', async () => {
    await bring()
    const whole = level(43)
    await writeFile(file, '')
    await pause(100)
    await writeFile(file, whole.slice(0, whole.length / 2))
    await pause(100)
    expect(follower.state()).toMatchObject({ trouble: null, news: null })
    await writeFile(file, whole)
    await news()
    expect(told.some((state) => state.trouble !== null)).toBe(false)
  })

  it('says nothing when only the view of Path of Building changed', async () => {
    await bring(file, PRETEND_XML.replace('<Build ', '<Build viewMode="TREE" '))
    await writeFile(
      file,
      PRETEND_XML.replace('<Build ', '<Build viewMode="ITEMS" ').replace(
        '<Notes>',
        '<TreeView zoomX="3" searchStr="life"/><Notes>'
      )
    )
    await pause()
    expect(follower.state().news).toBeNull()
  })

  it('sees a saving with the size and the time of the one before', async () => {
    await bring()
    const { atime, mtime } = await stat(file)
    await utimes(file, atime, mtime)
    await pause()
    await writeFile(file, level(43))
    await utimes(file, atime, mtime)
    await news()
  })

  it('goes on looking after a look that failed', async () => {
    await bring()
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined)
    vi.spyOn(store, 'getCurrentXml').mockRejectedValueOnce(new Error('EBUSY'))
    await writeFile(file, level(43))
    await news()
  })

  it('follows the file also when that could not be written down', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await follower.get()
    const taken = path.join(data, `${POE2_FOLLOW_FILE}.tmp`)
    await mkdir(taken)
    await bring()
    await writeFile(file, level(43))
    await news()
    await rm(taken, { recursive: true })
    vi.mocked(console.error).mockRestore()
  })

  it('forgets the news when the file goes back to what it was', async () => {
    await bring()
    await writeFile(file, level(43))
    await news()
    await writeFile(file, PRETEND_XML)
    await until((state) => state.news === null)
  })
})

describe('the file has another build now', () => {
  const TITAN = level(60)
    .replace('className="Witch"', 'className="Warrior"')
    .replace('"Lich"', '"Titan"')
  type Kept = { level: number | null; label: string; current: boolean }
  const kept = async (): Promise<Kept[]> =>
    (await store.listKept()).map((one) => ({
      level: one.level,
      label: one.label || one.name,
      current: one.current
    }))
  /** All that is on the disk of the one build here, but what it follows. */
  const filesOf = async (folder: string): Promise<Record<string, string>> => {
    const names = (await readdir(folder, { recursive: true })).filter(
      (name) =>
        name.endsWith('.json') &&
        !name.endsWith(POE2_FOLLOW_FILE) &&
        !name.endsWith('poe2-builds.json')
    )
    return Object.fromEntries(
      await Promise.all(
        names.map(async (name) => [name, await readFile(path.join(folder, name), 'utf8')])
      )
    )
  }

  it('brings it beside, and the one here stays whole with its accepted swaps', async () => {
    await bring()
    await accept(RING_SWAP)
    const mine = (await store.listKept())[0]!
    await store.edits.rename(mine.id, 'Minha')
    const before = await store.getSaved()
    const files = await filesOf(data)
    expect(Object.keys(files)).toContain(POE2_SWAPS_FILE)
    await writeFile(file, TITAN)
    const { id, ask, isOther } = await news()
    expect([ask, isOther, await levelNow()]).toEqual([null, true, 42])
    expect(await follower.take(id)).toBe('done')
    expect(await levelNow()).toBe(60)
    expect(await kept()).toMatchObject([
      { level: 60, current: true },
      { level: 42, label: 'Minha' }
    ])
    await store.use(mine.id)
    expect(await store.getSaved()).toEqual(before)
    expect(await filesOf(data)).toMatchObject(files)
    expect(await desk.undo(RING_SWAP.id)).toMatchObject({ status: 'undone' })
  })

  it('goes on in the new one however many times it is saved, and lets the old one go', async () => {
    await bring()
    const mine = (await store.listKept())[0]!.id
    await writeFile(file, TITAN)
    await follower.take((await news()).id)
    for (const at of [61, 62, 63]) {
      await writeFile(file, TITAN.replace('level="60"', `level="${at}"`))
      const found = await news()
      expect(found.isOther).toBe(false)
      expect(await follower.take(found.id)).toBe('done')
    }
    expect((await kept()).map((one) => one.level)).toEqual([63, 42])
    await store.use(mine)
    await until((state) => state.file === null)
    await writeFile(file, TITAN.replace('level="60"', 'level="64"'))
    reopen()
    await pause()
    expect(follower.state()).toMatchObject({ file: null, news: null })
    expect((await kept()).map((one) => one.level)).toEqual([42, 63])
  })

  it('finds the one it already kept when the file goes back to it', async () => {
    await bring()
    for (const xml of [TITAN, PRETEND_XML, TITAN]) {
      await writeFile(file, xml)
      expect(await follower.take((await news()).id)).toBe('done')
    }
    expect((await kept()).map((one) => one.level)).toEqual([60, 42])
  })

  it('knows each of the two again when both go on being saved in the file', async () => {
    await bring()
    const mine = (await store.listKept())[0]!.id
    await store.edits.rename(mine, 'Minha')
    const { importedAt } = (await store.getCurrent())!.source
    const take = async (xml: string): Promise<void> => {
      await writeFile(file, xml)
      const { id, isOther } = await news()
      expect(isOther).toBe(true)
      expect(await follower.take(id)).toBe('done')
    }
    await take(TITAN)
    for (const at of [43, 44, 45]) {
      await take(level(at))
      // It follows the file again, and what is new in it comes as in any saving.
      const found = await news()
      expect(found).toMatchObject({ isOther: false, ask: null })
      expect(await follower.take(found.id)).toBe('done')
      expect((await store.getCurrent())!.source.importedAt).toBe(importedAt)
      await take(TITAN.replace('level="60"', `level="${at + 20}"`))
      await follower.take((await news()).id)
      reopen()
      await follower.get()
    }
    expect(await kept()).toMatchObject([
      { level: 65, current: true },
      { level: 45, label: 'Minha' }
    ])
  })

  it('asks before the one that came again loses a swap accepted in it', async () => {
    await bring()
    await accept(RING_SWAP)
    await writeFile(file, TITAN)
    await follower.take((await news()).id)
    await writeFile(file, level(43))
    await follower.take((await news()).id)
    expect(await news()).toMatchObject({ isOther: false, ask: 'swaps' })
    expect(await levelNow()).toBe(42)
    expect(await kept()).toHaveLength(2)
  })

  it('never touches one that the person brought from the file by hand', async () => {
    await bring()
    await writeFile(file, TITAN)
    await follower.take((await news()).id)
    await bring(file, level(50))
    await othersLetGo(store.original, file)
    for (const xml of [TITAN, level(51)]) {
      await writeFile(file, xml)
      await follower.take((await news()).id)
    }
    await follower.take((await news()).id)
    expect((await kept()).map((one) => one.level).toSorted()).toEqual([42, 51, 60])
  })

  it('stays one build with the ascendancy changed back and forth', async () => {
    await bring()
    const names = ['Abyssal Lich', 'None', 'Lich', 'Infernalist', 'Lich', 'Infernalist']
    for (const [at, name] of names.entries()) {
      await writeFile(file, level(43 + at).replace('"Lich"', `"${name}"`))
      const { id, isOther } = await news()
      expect([name, isOther]).toEqual([name, false])
      expect(await follower.take(id)).toBe('done')
    }
    expect((await kept()).map((one) => one.level)).toEqual([48])
  })

  it('does so too when it was saved with the app closed', async () => {
    await bring()
    follower.close()
    await follower.get()
    await writeFile(file, TITAN)
    open()
    const found = await news()
    expect(found.isOther).toBe(true)
    await follower.take(found.id)
    expect((await kept()).map((one) => one.level)).toEqual([60, 42])
  })

  it('changes nothing when the list has no room for it', async () => {
    await bring()
    const mine = (await store.listKept())[0]!.id
    for (let at = 1; at < MOST_KEPT_BUILDS; at += 1) {
      await store.importText(level(at), `Other ${at}.xml`)
    }
    await store.use(mine)
    await until((state) => state.file !== null)
    await writeFile(file, TITAN)
    expect(await follower.take((await news()).id)).toBe('no-room')
    expect(await levelNow()).toBe(42)
    expect(await store.listKept()).toHaveLength(MOST_KEPT_BUILDS)
    expect(follower.state()).toMatchObject({ file: 'Minha Lich.xml', news: { isOther: true } })
  })
})

describe('the file is not there or not good', () => {
  it.each([
    ['gone', () => rm(file)],
    ['gone', () => rename(file, `${file}.old`)],
    ['gone', () => rename(path.dirname(file), path.join(home, 'Other'))],
    ['damaged', () => writeFile(file, 'nothing of a build')],
    ['damaged', () => writeFile(file, level(43).slice(0, 900))],
    ['damaged', () => writeFile(file, level(43).replaceAll('PathOfBuilding2', 'PathOfBuilding'))],
    ['damaged', () => writeFile(file, level(43) + ' '.repeat(MAX_POB_XML_BYTES))]
  ] as const)('keeps the build, says %s, and goes on when it is back', async (which, harm) => {
    await bring()
    await harm()
    await trouble(which)
    expect(await levelNow()).toBe(42)
    expect(writes).toBe(1)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, level(44))
    await follower.take((await news()).id)
    expect(follower.state().trouble).toBeNull()
    expect(await levelNow()).toBe(44)
  })

  it('does not say it is gone when another takes its place at once', async () => {
    // On a busy PC the short pause below takes much longer.
    follower.close()
    open({ ...PACE, gone: 3000 })
    await bring()
    told = []
    await writeFile(`${file}.tmp`, level(43))
    await rm(file)
    await pause(50)
    await rename(`${file}.tmp`, file)
    await news()
    expect(told.some((state) => state.trouble !== null)).toBe(false)
  })

  it('does not follow a folder that became a link', async () => {
    await bring()
    const other = path.join(home, 'secret')
    await mkdir(other)
    await writeFile(path.join(other, 'Minha Lich.xml'), level(99))
    await rename(path.dirname(file), path.join(home, 'Old'))
    await symlink(other, path.dirname(file), 'junction')
    await trouble('unreadable')
    expect(follower.state().news).toBeNull()
    expect(await levelNow()).toBe(42)
  })

  it('does not follow a file reached by a link, or on another PC', async () => {
    const link = path.join(home, 'link')
    await symlink(path.dirname(file), link, 'junction')
    await bring(path.join(link, 'Minha Lich.xml'))
    expect(follower.state()).toMatchObject({ file: null, notFollowed: 'place' })
    await follower.follow('\\\\server\\share\\a.xml', (await store.getCurrent())!, PRETEND_XML)
    expect(follower.state().file).toBeNull()
  })
})

describe('swaps accepted in the app', () => {
  it('asks only when the file does not have them', async () => {
    await bring()
    await accept(SUPPORT)
    await accept(RING_SWAP)
    await writeFile(file, level(43))
    const { id, missing } = await news()
    expect(missing).toEqual([
      { id: RING_SWAP.id, out: ['Old Loop'], in: ['New Loop'] },
      { id: SUPPORT.id, out: ['Swift Affliction I'], in: ['Magnified Area II'] }
    ])
    expect(await levelNow()).toBe(42)
    await follower.keep(id)
    await pause()
    expect(follower.state().news).toBeNull()
    expect((await store.getCurrent())?.sets.items[0]?.slots['Ring 1']?.name).toBe('New Loop')
    // Asked for by the person, it is there again; and so it is when the file is saved again.
    expect((await follower.readNow()).news?.missing).toHaveLength(2)
    await follower.keep((await news()).id)
    await writeFile(file, level(44))
    expect((await news()).missing).toHaveLength(2)
  })

  it('names only the ones the file lacks', async () => {
    await bring()
    await accept(SUPPORT)
    await accept(RING_SWAP)
    const done = PRETEND_XML.replace(/<Gem nameSpec="Swift[^>]*>/, (gem) =>
      gem
        .replace('Swift Affliction I', 'Magnified Area II')
        .replace('SupportGemSwift', 'SupportGemMagnified')
    )
    await writeFile(file, level(43, done))
    expect((await news()).missing.map(({ id }) => id)).toEqual([RING_SWAP.id])
  })

  it('keeps the way back when the file only caught up with the app', async () => {
    await bring()
    await firstLook()
    await accept(RING_SWAP)
    const mine = PRETEND_XML.replace('Old Loop', 'My Loop').replace(
      '+10 to maximum Life',
      '+55 to maximum Life'
    )
    const before = follower.state().readAt
    await writeFile(file, mine)
    await until((state) => state.readAt !== before)
    expect(follower.state().news).toBeNull()
    expect(await desk.undo(RING_SWAP.id)).toMatchObject({ status: 'undone' })
  })

  const RINGED = PRETEND_XML.replace('+10 to', '+55 to')
  it.each([
    ['a quality', RINGED.replace('Twig Focus', 'Twig Focus\nQuality: 20')],
    ['a corruption', RINGED.replace('Twig Focus', 'Twig Focus\nCorrupted')],
    ['a rune', RINGED.replace('<ItemSet id="1" weaponSet="1">', (set) => `${set}${RUNE}`)],
    ['how a skill is used', RINGED.replace('level="14"', 'level="14" skillPart="2"')],
    ['the notes', RINGED.replace('wrote it', 'wrote again')]
  ])('does not lose %s changed together with the swap', async (_what, xml) => {
    await bring()
    await accept(RING_SWAP)
    await writeFile(file, xml)
    expect((await news()).missing).toEqual([])
  })

  it('takes a file with the swaps and more without asking', async () => {
    await bring()
    await accept(RING_SWAP)
    await writeFile(file, level(50, PRETEND_XML.replace('+10 to', '+55 to')))
    const { id, missing } = await news()
    expect(missing).toEqual([])
    await follower.take(id)
    expect(await levelNow()).toBe(50)
  })

  it('offers the file again when the swap it was refused for is undone', async () => {
    await bring()
    await accept(RING_SWAP)
    await writeFile(file, level(43))
    await follower.keep((await news()).id)
    await pause()
    expect(follower.state()).toMatchObject({ news: null, differs: true })
    // Another swap changes nothing of that choice.
    await accept(SUPPORT)
    await pause()
    expect(follower.state()).toMatchObject({ news: null, differs: true })
    await desk.undo(SUPPORT.id)
    await desk.undo(RING_SWAP.id)
    const offer = await news()
    expect(offer).toMatchObject({ ask: 'undone', missing: [] })
    // Also when the app closes before the answer, and not after it.
    reopen()
    const again = await news()
    expect(again.ask).toBe('undone')
    await follower.keep(again.id)
    reopen()
    await pause()
    expect(follower.state()).toMatchObject({ news: null, differs: true })
    expect((await follower.readNow()).news).not.toBeNull()
  })

  it('gives the time of the last reading that is in the build here', async () => {
    await bring()
    await firstLook()
    const { readAt } = follower.state()
    await accept(RING_SWAP)
    await writeFile(file, level(43))
    const { id } = await news()
    expect(follower.state()).toMatchObject({ readAt, differs: false })
    await follower.keep(id)
    expect(follower.state()).toMatchObject({ readAt, differs: true })
    await follower.readNow()
    await follower.take((await news()).id)
    expect(follower.state().differs).toBe(false)
    expect(follower.state().readAt! > readAt!).toBe(true)
    await writeFile(file, level(44))
    await follower.take((await news()).id)
    expect(follower.state().differs).toBe(false)
  })

  it('asks when the list of the accepted swaps was lost', async () => {
    await bring()
    await accept(RING_SWAP)
    await rm(path.join(data, POE2_SWAPS_FILE))
    await writeFile(file, level(43))
    expect(await news()).toMatchObject({ ask: 'unknown', missing: [] })
    expect(await levelNow()).toBe(42)
  })

  it('says that a swap undone here came back with the file, and only then', async () => {
    const ringed = PRETEND_XML.replace('+10 to', '+55 to')
    await bring()
    await firstLook()
    await accept(RING_SWAP)
    const { readAt } = follower.state()
    await writeFile(file, ringed)
    await until((state) => state.readAt !== readAt)
    await desk.undo(RING_SWAP.id)
    await follower.get()
    reopen()
    await follower.get()
    await writeFile(file, level(43))
    expect(await news()).toMatchObject({ ask: null, isBack: false })
    await writeFile(file, level(44, ringed))
    await until((state) => state.news?.isBack === true)
    const { id, ask } = await news()
    expect(ask).toBeNull()
    await follower.take(id)
    await writeFile(file, level(45, ringed))
    expect(await news()).toMatchObject({ ask: null, isBack: false })
  })

  it('looks again when a swap is accepted while the news wait', async () => {
    await bring()
    await writeFile(file, level(43))
    const { id } = await news()
    await accept(RING_SWAP)
    await until((state) => state.news !== null && state.news.id !== id)
    expect(await follower.take(id)).toBe('stale')
    expect((await news()).missing.map((swap) => swap.id)).toEqual([RING_SWAP.id])
    await desk.undo(RING_SWAP.id)
    await until((state) => state.news?.missing.length === 0)
  })
})

describe('the app closes and opens', () => {
  it('finds what was saved meanwhile, and nothing when nothing was', async () => {
    await bring()
    reopen()
    await until((state) => state.readAt !== null)
    await pause()
    expect(follower.state()).toMatchObject({ news: null, trouble: null, file: 'Minha Lich.xml' })
    follower.close()
    await writeFile(file, level(43))
    open()
    await news()
    // Closed before the window took it: it is still news.
    reopen()
    await follower.take((await news()).id)
    reopen()
    await pause()
    expect(follower.state().news).toBeNull()
    expect(await levelNow()).toBe(43)
  })

  it('goes on after a stop between saving the build and noting it', async () => {
    await bring()
    const before = await readFile(path.join(data, POE2_FOLLOW_FILE), 'utf8')
    await writeFile(file, level(43))
    await follower.take((await news()).id)
    follower.close()
    await follower.get()
    await writeFile(path.join(data, POE2_FOLLOW_FILE), before)
    open()
    const { readAt } = await follower.get()
    await until((state) => state.readAt !== readAt)
    expect(follower.state().news).toBeNull()
    await writeFile(file, PRETEND_XML)
    await news()
  })

  it('remembers a kept build and its accepted swaps', async () => {
    await bring()
    await accept(RING_SWAP)
    await writeFile(file, level(43))
    await follower.keep((await news()).id)
    reopen()
    await pause()
    expect(follower.state().news).toBeNull()
  })
})

describe('what is followed', () => {
  it('says why a build is not followed, for as long as it is that one', async () => {
    await writeFile(file, PRETEND_XML)
    await follower.cannotFollow(await store.importText(PRETEND_XML, 'a.xml'), 'dropped')
    reopen()
    expect(await follower.get()).toMatchObject({ file: null, notFollowed: 'dropped' })
    await follower.follow('C:/a/Mine.build', (await store.getCurrent())!, PRETEND_XML)
    expect(follower.state()).toMatchObject({ file: null, notFollowed: 'planner' })
    await bring()
    expect(follower.state()).toMatchObject({ file: 'Minha Lich.xml', notFollowed: null })
    await follower.cannotFollow((await store.getCurrent())!, 'place')
    // The one from before takes its place, and what was said of it comes back with it.
    await store.clear()
    expect((await follower.get()).notFollowed).toBe('planner')
    await store.clear()
    expect((await follower.get()).notFollowed).toBeNull()
  })

  it('stops with another build, and with none', async () => {
    await bring()
    await store.importText(PRETEND_XML, 'other.xml')
    await until((state) => state.file === null)
    await writeFile(file, level(43))
    await pause()
    expect(follower.state().news).toBeNull()
    await bring()
    await store.clear()
    await until((state) => state.file === null)
    // It is told before it is written down.
    await follower.get()
    expect(await readFile(path.join(data, POE2_FOLLOW_FILE), 'utf8')).not.toContain('Lich')
  })

  it('leaves nothing of a build removed while its file was being read', async () => {
    await bring()
    await store.importText(PRETEND_XML, 'other.xml')
    await until((state) => state.file === null)
    await bring()
    await firstLook()
    let goOn = (): void => {}
    const reading = new Promise<void>((isReading) => {
      midway = () => {
        isReading()
        return new Promise((resolve) => (goOn = resolve))
      }
    })
    await writeFile(file, level(43))
    await reading
    midway = async () => {}
    await store.clear()
    goOn()
    await until((state) => state.file === null)
    await follower.get()
    expect(await readFile(path.join(data, POE2_FOLLOW_FILE), 'utf8')).not.toContain('Lich')
  })

  it('keeps the choice made while the build it follows is taken out of the list', async () => {
    for (let round = 0; round < 10; round += 1) {
      await bring()
      const on = round % 2 === 1
      const turned = follower.setOn(on)
      await Promise.all([store.clear(), turned])
      await follower.get()
      const kept = JSON.parse(await readFile(path.join(data, POE2_FOLLOW_FILE), 'utf8'))
      expect(kept).toEqual({ on, followed: null, left: null, rested: null })
      expect(await store.getCurrent()).toBeNull()
    }
  })

  it('turned off, it looks at nothing until it is asked, also the next time', async () => {
    await bring()
    await follower.setOn(false)
    await writeFile(file, level(43))
    await pause()
    expect(follower.state().news).toBeNull()
    reopen()
    await pause()
    expect(await follower.get()).toMatchObject({ on: false, file: 'Minha Lich.xml', news: null })
    expect((await follower.readNow()).news).not.toBeNull()
    await follower.setOn(true)
    await news()
  })

  it('reads now also in the middle of a saving, and says when it is gone', async () => {
    await bring()
    await follower.setOn(false)
    await writeFile(file, '')
    setTimeout(() => void writeFile(file, level(43)), 30)
    expect((await follower.readNow()).news).not.toBeNull()
    await rm(file)
    expect((await follower.readNow()).trouble).toBe('gone')
  })
})
