import { readdir, readFile, writeFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { MOST_KEPT_BUILDS } from '../../../shared/poe2/build'
import { POE2_SWAPS_FILE } from '../swap/swap-history'
import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { POE2_FOLLOW_FILE } from './follow-file'
import { othersLetGo } from './let-go'
import path from 'node:path'
import {
  RING_SWAP,
  level,
  data,
  file,
  store,
  desk,
  follower,
  open,
  bring,
  pause,
  levelNow,
  until,
  news,
  accept,
  reopen
} from './follower-bench.test-support'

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

  describe('a small build all inside a bigger one', () => {
    const build = (at: number, points: number, skills: readonly string[]): string =>
      level(at)
        .replace(
          /<Skills [\s\S]*<\/Skills>/,
          `<Skills activeSkillSet="1"><SkillSet id="1">${skills
            .map(
              (name) =>
                `<Skill enabled="true"><Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${name}"/></Skill>`
            )
            .join('')}</SkillSet></Skills>`
        )
        .replace(
          /<Tree [\s\S]*<\/Tree>/,
          `<Tree activeSpec="1"><Spec treeVersion="0_4" nodes="${Array.from({ length: points }, (_, one) => one + 1).join(',')}"/></Tree>`
        )
    const BIG = ['Contagion', 'Despair', 'Blasphemy']
    const big = (at = 90): string => build(at, 100, BIG)
    const small = (at = 24): string => build(at, 25, ['Spark'])
    /** Until the file has nothing more to give. */
    const save = async (xml: string): Promise<void> => {
      await writeFile(file, xml)
      const first = await news()
      expect(first.ask).toBeNull()
      expect(await follower.take(first.id)).toBe('done')
      await pause()
      const { news: more } = await follower.get()
      if (more) {
        expect(more).toMatchObject({ ask: null, isOther: false })
        expect(await follower.take(more.id)).toBe('done')
      }
    }

    it.each([
      ['the same', 0],
      ['a level up', 1]
    ])('goes back to each, four times, with the bigger one %s', async (_, up) => {
      await bring(file, big())
      await save(small())
      const id = (await store.listKept())[0]!.id
      await store.edits.rename(id, 'A de 24')
      await accept(RING_SWAP)
      const mine = await store.getSaved()
      for (let turn = 1; turn <= 4; turn += 1) {
        await save(big(90 + up * turn))
        expect(await kept()).toMatchObject([
          { level: 90 + up * turn, current: true },
          { level: 24, label: 'A de 24' }
        ])
        expect((await store.openKept(id))?.xml).toBe(mine?.xml)
        await save(small())
        expect((await store.getSaved())?.xml).toBe(mine?.xml)
        reopen()
        await follower.get()
      }
      expect(await kept()).toHaveLength(2)
    })

    it('goes back to the bigger one the person had brought again by hand', async () => {
      await bring(file, big())
      await bring(file, small())
      await othersLetGo(store.original, file)
      await save(big())
      expect((await kept()).map((one) => one.level)).toEqual([90, 24])
    })

    it('still grows in place, step by step, while the bigger one rests', async () => {
      await bring(file, big())
      await save(small())
      for (const [at, points] of [
        [30, 32],
        [38, 40],
        [47, 50]
      ] as const) {
        await save(build(at, points, ['Spark']))
      }
      expect((await kept()).map((one) => one.level)).toEqual([47, 90])
    })

    it('says that it seems another one when it asks, and keeps the one here whole', async () => {
      await bring(file, small())
      await accept(RING_SWAP)
      const mine = await store.getSaved()
      const { id } = (await store.listKept())[0]!
      await writeFile(file, big())
      const asked = await news()
      expect(asked).toMatchObject({ ask: 'swaps', isOther: true })
      expect(await follower.take(asked.id)).toBe('done')
      expect((await kept()).map((one) => one.level)).toEqual([90, 24])
      expect((await store.openKept(id))?.xml).toBe(mine?.xml)
    })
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
