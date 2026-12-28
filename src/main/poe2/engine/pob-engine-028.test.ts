import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { readCopiedPiece } from './build-copied-piece'
import { PobEngineController } from './pob-engine-controller'
import { getCompactTreeJsonPath, getPobEngineResourcePaths } from './pob-engine-paths'

const item = (id: number, base: string, ...mods: string[]): string =>
  `<Item id="${id}">Rarity: RARE\nOld Thing\n${base}\nImplicits: 0\n${mods.join('\n')}</Item>`

const build = (main: string, off: string, body = 'Rusted Cuirass'): string => `<?xml version="1.0"?>
<PathOfBuilding2>
  <Build level="80" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"/></Skills>
  <Items activeItemSet="1">
${item(1, main)}
${off ? item(2, off, '+50 to maximum Life') : ''}
${item(3, body, '+100 to maximum Life')}
<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/>${off ? '<Slot name="Weapon 2" itemId="2"/>' : ''}<Slot name="Body Armour" itemId="3"/></ItemSet></Items>
</PathOfBuilding2>`

const copied = (itemClass: string, base: string, ...mods: string[]): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    'New Thing',
    base,
    '--------',
    'Item Level: 75',
    '--------',
    ...mods
  ].join('\r\n')

// Path of Building 0.28.0 renamed kinds of piece and changed the 1.0 tree in place.
describe.runIf(process.platform === 'win32')('what 0.28.0 renamed', () => {
  let folder: string
  let controller: PobEngineController
  const judge = async (raw: string) =>
    (await controller.read((send) => readCopiedPiece(send, raw)))?.judged

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-028-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir: folder, workerEntryPath },
      idleTimeoutMs: 0
    })
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it.each([
    ['Bucklers', 'Leather Buckler'],
    ['Targes', 'Hardwood Targe'],
    ['Crest Shields', 'Blazon Crest Shield'],
    ['Tower Shields', 'Splintered Tower Shield']
  ])(
    'still weighs one of the %s against another kind of shield',
    async (itemClass, base) => {
      await controller.loadBuild(build('Wooden Club', 'Braced Tower Shield'))
      const judged = await judge(copied(itemClass, base, '+90 to maximum Life'))
      expect(judged?.answer).not.toBe('other-build')
      expect(judged?.answer).not.toBe('cannot-tell')
      expect(judged?.facts?.category).toBe('armour.shield')
      expect(judged?.facts?.mods[0]?.ids?.length).toBeGreaterThan(0)
    },
    60_000
  )

  it('still knows the mods of a quarterstaff', async () => {
    await controller.loadBuild(build('Gothic Quarterstaff', ''))
    const judged = await judge(
      copied(
        'Quarterstaves',
        'Gothic Quarterstaff',
        'Adds 10 to 20 Fire Damage',
        '+20 to Dexterity'
      )
    )
    expect(judged?.facts?.category).toBe('weapon.warstaff')
    expect(judged?.facts?.mods.map(({ ids }) => (ids?.length ?? 0) > 0)).toEqual([true, true])
  }, 60_000)

  it('takes a staff and a quarterstaff for different weapons', async () => {
    await controller.loadBuild(build('Gothic Quarterstaff', ''))
    // With no skill in the build, all it does is hit with the weapon in use, and that goes with it.
    expect(await judge(copied('Staves', 'Ashen Staff', '+5 to Strength'))).toMatchObject({
      answer: 'cannot-tell',
      reason: 'loses-skill'
    })
  }, 60_000)

  it('keeps a piece saved with a base name PoB forgot it renamed', async () => {
    const life = async (body: string) =>
      (await controller.loadBuild(build('Wooden Club', '', body))).data.stats.resources
    expect(await life('Runemastered Torment Jacket')).toEqual(
      await life('Runemastered Reckoner Jacket')
    )
  }, 60_000)

  // A mod can ask for a higher level than the base, so the level alone does not tell the two apart.
  it.each([
    [
      'Body Armour',
      'Runemastered Leather Vest',
      'Metadata/Items/Armours/BodyArmours/FourBodyDex1VerisiumUnique'
    ],
    [
      'Gloves',
      'Runemastered Spiral Wraps',
      'Metadata/Items/Armours/Gloves/FourGlovesDexInt3VerisiumUnique'
    ]
  ])(
    'keeps the %s called %s in an old build, now that another base has its name',
    async (slot, base, id) => {
      const defences = async (extra: string) =>
        (
          await controller.loadBuild(
            build('Wooden Club', '', `${base}\nLevelReq: 64${extra}`).replace('Body Armour', slot)
          )
        ).data.stats.defences
      const saved = await defences('')
      expect(saved).toEqual(await defences(`\nBase Type Id: ${id}1`))
      expect(saved).not.toEqual(await defences(`\nBase Type Id: ${id}2`))
    },
    60_000
  )

  it('shows the same 1.0 tree the engine counts', async () => {
    const tree = JSON.parse(
      await readFile(getCompactTreeJsonPath('1_0'), 'utf8')
    ) as Poe2CompactTree
    const lua = await readFile(
      path.join(getPobEngineResourcePaths().pobRoot, 'src/TreeData/1_0/tree.lua'),
      'utf8'
    )
    const counted = [...lua.matchAll(/^\t\t\tskill=(\d+),$/gm)].map(([, id]) => id)
    const shown = new Set(Object.keys(tree.nodes))
    // The official export leaves this one out: Path of Building adds it for a quest choice.
    expect(counted.length).toBeGreaterThan(5000)
    expect(counted.filter((id) => !shown.has(id))).toEqual(['13254'])
  })
})
