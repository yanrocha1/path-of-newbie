import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Poe2Build, Poe2BuildError } from '../../../shared/poe2/build'
import { COMPANION_BUILD_FILE } from '../../../shared/poe2/companion-choices'
import { MAX_POB_XML_BYTES } from './build-limits'
import { KEPT_LIST_FILE } from './kept-list'
import { POE2_BUILD_OLD_XML_FILE, POE2_BUILD_STORAGE_FILE, Poe2BuildStore } from './build-store'

const TINY_XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build className="Ranger" ascendClassName="Deadeye" level="55" mainSocketGroup="1" targetVersion="0_1">
    <PlayerStat stat="Life" value="1400" />
  </Build>
  <Items activeItemSet="1">
    <Item id="1">
Rarity: NORMAL
Composite Bow
Implicits: 0
    </Item>
    <ItemSet id="1" title="Main" weaponSet="1">
      <Slot name="Weapon 1" itemId="1" />
    </ItemSet>
  </Items>
  <Skills activeSkillSet="1">
    <SkillSet id="1" title="Main">
      <Skill enabled="true">
        <Gem nameSpec="Lightning Arrow" level="15" quality="10" gemId="Metadata/Items/Gems/SkillGemLightningArrow" skillId="LightningArrowPlayer" />
      </Skill>
    </SkillSet>
  </Skills>
  <Tree activeSpec="1">
    <Spec title="Main" treeVersion="1_0" nodes="11,22,33" />
  </Tree>
  <Config activeConfigSet="1" />
  <Notes>Test build</Notes>
</PathOfBuilding2>`

function encodePob(xml: string): string {
  return deflateSync(Buffer.from(xml, 'utf8')).toString('base64url')
}

let tempRoot: string

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(tmpdir(), 'poe2-build-store-'))
})

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true })
})

describe('Poe2BuildStore', () => {
  it('saves the imported build for offline reopen and notifies listeners on change and clear', async () => {
    const events: (Poe2Build | null)[] = []
    const store = new Poe2BuildStore({
      userDataDir: tempRoot,
      now: () => '2026-12-22T12:00:00.000Z',
      onChanged: (build) => events.push(build)
    })

    expect(await store.getCurrent()).toBeNull()
    expect(events).toEqual([null])

    const saved = await store.importCode(encodePob(TINY_XML))
    expect(saved.character.ascendancy).toBe('Deadeye')
    expect(events).toHaveLength(2)
    expect(events[1]?.character.level).toBe(55)

    // Reopen in a fresh instance without any network call
    const reopened = new Poe2BuildStore({ userDataDir: tempRoot })
    const loaded = await reopened.getCurrent()
    expect(loaded).toEqual(saved)

    await store.clear()
    expect(await reopened.getCurrent()).toEqual(saved)
    expect(await new Poe2BuildStore({ userDataDir: tempRoot }).getCurrent()).toBeNull()
    expect(events.at(-1)).toBeNull()
  })

  it('imports an XML file storing only its basename and rejects oversized XML files before parsing', async () => {
    const xmlPath = path.join(tempRoot, 'sample.xml')
    await writeFile(xmlPath, TINY_XML, 'utf8')

    const store = new Poe2BuildStore({ userDataDir: tempRoot })
    const build = await store.importFile(xmlPath)
    expect(build.source.kind).toBe('file')
    if (build.source.kind === 'file') {
      expect(build.source.fileName).toBe('sample.xml')
    }

    const hugePath = path.join(tempRoot, 'huge.xml')
    await writeFile(hugePath, 'a'.repeat(MAX_POB_XML_BYTES + 100), 'utf8')
    await expect(store.importFile(hugePath)).rejects.toMatchObject({
      name: 'Poe2BuildError',
      code: 'too-large'
    } satisfies Partial<Poe2BuildError>)
  })

  it('never holds the build of one import with the text of another', async () => {
    const other = TINY_XML.replace('level="55"', 'level="56"')
    const store = new Poe2BuildStore({ userDataDir: tempRoot })
    await store.importText(TINY_XML, 'first.xml')
    const reopened = async () => {
      const again = new Poe2BuildStore({ userDataDir: tempRoot })
      return [(await again.getCurrent())?.character.level, await again.getCurrentXml()]
    }

    // The disk refuses at the moment the new version would take its place.
    await mkdir(path.join(tempRoot, `${POE2_BUILD_STORAGE_FILE}.tmp`))
    await expect(store.importText(other, 'first.xml', { into: 'first' })).rejects.toMatchObject({
      code: 'not-saved'
    })
    expect((await store.getCurrent())?.character.level).toBe(55)
    expect(await reopened()).toEqual([55, TINY_XML])

    await rm(path.join(tempRoot, `${POE2_BUILD_STORAGE_FILE}.tmp`), { recursive: true })
    await store.importText(other, 'first.xml', { into: 'first' })
    expect(await reopened()).toEqual([56, other])
    expect((await readdir(tempRoot)).toSorted()).toEqual([POE2_BUILD_STORAGE_FILE, KEPT_LIST_FILE])
  })

  it('settles two files left of different builds by an earlier version', async () => {
    const newer = await new Poe2BuildStore({ userDataDir: tempRoot }).importText(
      TINY_XML.replace('level="55"', 'level="56"'),
      'other.xml'
    )
    await writeFile(path.join(tempRoot, POE2_BUILD_STORAGE_FILE), JSON.stringify(newer))
    await writeFile(path.join(tempRoot, POE2_BUILD_OLD_XML_FILE), TINY_XML)
    const reopened = new Poe2BuildStore({ userDataDir: tempRoot })
    expect((await reopened.getCurrent())?.character.level).toBe(55)
    expect(await reopened.getCurrentXml()).toBe(TINY_XML)
  })

  it('reads the header of the items of a build an older version saved', async () => {
    const saved = await new Poe2BuildStore({ userDataDir: tempRoot }).importCode(
      encodePob(TINY_XML.replace('Implicits: 0', 'Sockets: S\nImplicits: 0'))
    )
    const file = path.join(tempRoot, POE2_BUILD_STORAGE_FILE)
    const older = (await readFile(file, 'utf8')).replaceAll(/,\s*"header":\s*\{[^}]*\}/g, '')
    expect(older).not.toContain('"header"')
    await writeFile(file, older)
    expect(await new Poe2BuildStore({ userDataDir: tempRoot }).getCurrent()).toEqual(saved)
  })

  it('gives two readers at startup the same saved build', async () => {
    const saved = await new Poe2BuildStore({ userDataDir: tempRoot }).importCode(
      encodePob(TINY_XML)
    )
    const reopened = new Poe2BuildStore({ userDataDir: tempRoot })
    expect(await Promise.all([reopened.getCurrent(), reopened.getCurrent()])).toEqual([
      saved,
      saved
    ])
  })

  it('says the build was not saved, and keeps the previous one, when the disk refuses', async () => {
    const blocked = path.join(tempRoot, 'a-file')
    await writeFile(blocked, '', 'utf8')
    const events: (Poe2Build | null)[] = []
    const store = new Poe2BuildStore({
      userDataDir: blocked,
      onChanged: (build) => events.push(build)
    })
    await expect(store.importCode(encodePob(TINY_XML))).rejects.toMatchObject({ code: 'not-saved' })
    expect(events).toEqual([])
    expect(await store.getCurrent()).toBeNull()
    expect(events).toEqual([null])
  })

  it('removes the AI build summary and notifies listeners when poe2-build.json is missing', async () => {
    const companionDir = path.join(tempRoot, 'floating-workspace')
    const summaryPath = path.join(companionDir, COMPANION_BUILD_FILE)
    await mkdir(companionDir, { recursive: true })
    await writeFile(summaryPath, '{"key":"stale"}', 'utf8')

    const events: (Poe2Build | null)[] = []
    const store = new Poe2BuildStore({
      userDataDir: tempRoot,
      onChanged: (build) => events.push(build)
    })

    expect(await store.getCurrent()).toBeNull()
    expect(events).toEqual([null])
    await expect(access(summaryPath)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('removes the AI build summary and notifies listeners when poe2-build.json is damaged', async () => {
    const companionDir = path.join(tempRoot, 'floating-workspace')
    const summaryPath = path.join(companionDir, COMPANION_BUILD_FILE)
    await mkdir(companionDir, { recursive: true })
    await writeFile(summaryPath, '{"key":"stale"}', 'utf8')
    await writeFile(path.join(tempRoot, POE2_BUILD_STORAGE_FILE), '{broken-json', 'utf8')

    const events: (Poe2Build | null)[] = []
    const store = new Poe2BuildStore({
      userDataDir: tempRoot,
      onChanged: (build) => events.push(build)
    })

    expect(await store.getCurrent()).toBeNull()
    expect(events).toEqual([null])
    await expect(access(summaryPath)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('removes the AI build summary on clear()', async () => {
    const store = new Poe2BuildStore({ userDataDir: tempRoot })
    await store.importCode(encodePob(TINY_XML))
    const companionDir = path.join(tempRoot, 'floating-workspace')
    const summaryPath = path.join(companionDir, COMPANION_BUILD_FILE)
    await mkdir(companionDir, { recursive: true })
    await writeFile(summaryPath, '{"key":"saved"}', 'utf8')

    await store.clear()
    await expect(access(summaryPath)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
