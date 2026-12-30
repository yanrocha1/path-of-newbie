import type * as Files from 'node:fs/promises'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Poe2BuildStore } from '../build/build-store'
import { readCopiedItemSaved, saveCopiedItem } from '../copied-item/copied-item-setting'
import { readSavedValues, saveLastValues } from '../copied-item/last-values-file'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { newMemory, readMemory, saveMemory } from '../live/live-memory'
import { PlanShelf } from '../plan/plan-shelf'
import { TO_GAME_CHOICES_FILE, toGameChoices } from '../to-game/to-game-choices'
import { WrittenFiles } from '../to-game/written-files'
import { SwapHistory } from '../swap/swap-history'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { NO_LIMITS, readTradeLimits, saveTradeLimits } from '../trade-value/trade-limits'
import { readAsksSite, saveAsksSite } from '../trade-value/trade-value-setting'

/** Each name here is refused once, as Windows does while an antivirus reads the file. */
const held = vi.hoisted(() => new Set<string>())
/** And this one cannot be read at all. */
const broken = vi.hoisted(() => new Set<string>())
vi.mock('node:fs/promises', async (load) => {
  const real = await load<typeof Files>()
  const once =
    <T extends (...all: never[]) => Promise<unknown>>(act: T) =>
    async (...all: Parameters<T>) => {
      const name = String(all.at(act === (real.rename as unknown) ? 1 : 0))
      if ([...held].some((one) => name.endsWith(one) && held.delete(one))) {
        throw Object.assign(new Error('held'), { code: 'EBUSY' })
      }
      if (act === (real.readFile as unknown) && [...broken].some((one) => name.endsWith(one))) {
        throw Object.assign(new Error('broken'), { code: 'EIO' })
      }
      return act(...all)
    }
  return { ...real, readFile: once(real.readFile as never), rename: once(real.rename as never) }
})

let folder: string
beforeEach(async () => {
  held.clear()
  broken.clear()
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-held-'))
})
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }))

it('opens and changes the build', async () => {
  held.add('poe2-build.json')
  await new Poe2BuildStore({ userDataDir: folder }).importText(PRETEND_XML, 'mine.xml')
  expect(held.size).toBe(0)
  held.add('poe2-build.json')
  expect(await new Poe2BuildStore({ userDataDir: folder }).getCurrentXml()).toBe(PRETEND_XML)
  expect(held.size).toBe(0)
})

it('goes on with the names of the builds, and with the way back of a swap', async () => {
  const store = new Poe2BuildStore({ userDataDir: folder })
  const build = await store.importText(PRETEND_XML, 'mine.xml')
  const { id } = (await store.listKept())[0]!
  await store.edits.rename(id, 'My Witch')
  held.add('poe2-builds.json')
  const [kept] = await new Poe2BuildStore({ userDataDir: folder }).listKept()
  expect(kept?.label).toBe('My Witch')
  expect(held.size).toBe(0)

  const swaps = new SwapHistory(folder)
  const keep = (from: string, to: string): Promise<void> =>
    swaps.keep({ id: to, card: {} as never, after: fingerprintXml(to) }, { build, xml: from })
  await keep('one', 'two')
  held.add('poe2-build-swaps.json')
  await keep('two', 'three')
  expect((await swaps.behind('three')).map((swap) => swap.id)).toEqual(['three', 'two'])
  expect(held.size).toBe(0)
})

it('does not take what is known of the characters for nothing', async () => {
  const memory = { ...newMemory(), ai: true }
  await saveMemory(folder, memory)
  held.add('poe2-live.json')
  expect(await readMemory(folder)).toEqual(memory)
  expect(held.size).toBe(0)
})

it('stays away from the trade site after it refused', async () => {
  const limits = { ...NO_LIMITS, stoppedUntil: 5_000 }
  await saveTradeLimits(folder, limits)
  held.add('poe2-trade-limits.json')
  expect(await readTradeLimits(folder, 1_000)).toEqual(limits)
  expect(held.size).toBe(0)
})

it('keeps what the person chose, and the last values', async () => {
  await saveCopiedItem(folder, { on: true })
  await saveAsksSite(folder, { on: false, told: 'closed' })
  const one = {
    card: {
      id: 'one',
      text: 'Item Class: Rings\nRarity: Rare\nMine\nSapphire Ring\n--------\n+55 to maximum Life',
      price: { is: 'price', amount: 2, currency: 'exalted', at: 1, league: 'Pretend' }
    },
    at: 1
  }
  await saveLastValues(folder, [one as never])
  const files = ['poe2-copied-item.json', 'poe2-trade-site.json', 'poe2-last-values.json']
  files.forEach((file) => held.add(file))
  expect(await readCopiedItemSaved(folder)).toMatchObject({ on: true })
  expect(await readAsksSite(folder)).toEqual({ on: false, told: 'closed' })
  expect(await readSavedValues(folder)).toMatchObject([{ card: { id: 'one' } }])
  expect(held.size).toBe(0)
  files.forEach((file) => held.add(file))
  await saveCopiedItem(folder, { on: false })
  await saveAsksSite(folder, { on: true, told: 'closed' })
  await saveLastValues(folder, [])
  expect(held.size).toBe(0)
})

it('keeps the plans there were when another is made', async () => {
  const plan = (id: string) => ({ id, stopped: null, base: id, steps: [], hidden: 0 })
  const keep = (id: string): Promise<void> =>
    new PlanShelf(folder).keep(plan(id), async () => () => true)
  await keep('one')
  held.add('poe2-build-plans.json')
  await keep('two')
  expect(held.size).toBe(0)
  held.add('poe2-build-plans.json')
  expect((await new PlanShelf(folder).all()).map(({ id }) => id)).toEqual(['two', 'one'])
})

it('knows the files it wrote for the game, and how the person left the windows', async () => {
  const written = { owner: 'one', path: path.join(folder, 'one.build'), digest: 'a', look: 'b' }
  await new WrittenFiles(folder).keep(written)
  held.add('poe2-to-game.json')
  expect(
    await new WrittenFiles(folder).lastOf({ id: null, family: new Set(), owner: 'one' })
  ).toEqual(written)
  expect(held.size).toBe(0)

  vi.doMock('electron', () => ({ app: { getPath: () => folder } }))
  await writeFile(path.join(folder, 'poe2-windows.json'), JSON.stringify({ secondChat: true }))
  held.add('poe2-windows.json')
  const windows = await import('../windows/windows-store')
  await windows.loadSavedWindows()
  expect(windows.savedWindows().secondChat).toBe(true)
  expect(held.size).toBe(0)
})

it('never writes over what the person chose about the game while it cannot be read', async () => {
  await toGameChoices(folder).choose('no-offer', null)
  held.add(TO_GAME_CHOICES_FILE)
  await toGameChoices(folder).choose('no-follow', null)
  expect(held.size).toBe(0)
  const written = { owner: 'one', path: path.join(folder, 'one.build'), digest: 'a', look: 'b' }
  await new WrittenFiles(folder).keep(written)

  broken.add(TO_GAME_CHOICES_FILE).add('poe2-to-game.json')
  expect(await toGameChoices(folder).read()).toMatchObject({ offers: false, follows: false })
  await expect(toGameChoices(folder).choose('follow', null)).rejects.toThrow('broken')
  const other = { ...written, path: path.join(folder, 'two.build') }
  await expect(new WrittenFiles(folder).keep(other)).rejects.toThrow('broken')
  broken.clear()
  expect(await toGameChoices(folder).read()).toMatchObject({ offers: false, follows: false })
  expect(await new WrittenFiles(folder).at(written.path)).toEqual(written)
})
