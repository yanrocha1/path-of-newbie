import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Poe2CheckUp } from '../../../shared/poe2/engine'
import { buildCheckUp } from './pob-engine-check-up'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'

type Piece = readonly [slot: string, base: string, ...mods: string[]]

const gem = (name: string, level: number, id = name.replaceAll(' ', '')): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" skillId="${id}Player" variantId="${id}" level="${level}" quality="0" enabled="true" enableGlobal1="true" enableGlobal2="true" count="1"/>`

const build = (of: {
  readonly level: number
  readonly character: string
  readonly spec: string
  readonly gems: readonly string[]
  readonly pieces: readonly Piece[]
}): string => `<?xml version="1.0"?>
<PathOfBuilding2>
  <Build level="${of.level}" targetVersion="0_1" ${of.character} mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="Main" treeVersion="1_0" ${of.spec} nodes=""/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1">${of.gems.map((one) => `<Skill enabled="true" mainActiveSkill="1">${one}</Skill>`).join('')}</SkillSet></Skills>
  <Items activeItemSet="1">
${of.pieces.map(([, base, ...mods], at) => `<Item id="${at + 1}">Rarity: RARE\nTest Piece\n${base}\nImplicits: 0\n${mods.join('\n')}</Item>`).join('\n')}
<ItemSet id="1">${of.pieces.map(([slot], at) => `<Slot name="${slot}" itemId="${at + 1}"/>`).join('')}</ItemSet></Items>
</PathOfBuilding2>`

describe.runIf(process.platform === 'win32')('who asks for the missing attribute', () => {
  let folder: string
  let controller: PobEngineController
  const checked = async (xml: string): Promise<Poe2CheckUp> => {
    await controller.loadBuild(xml)
    return (await controller.read(buildCheckUp))!
  }

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-first-steps-'))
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

  it('is the gem in a Mercenary of the first acts', async () => {
    const { facts, findings } = await checked(
      build({
        level: 8,
        character: 'className="Mercenary" ascendClassName="None"',
        spec: 'classId="9" ascendClassId="0"',
        gems: [gem('Explosive Grenade', 3), gem('Spark', 5)],
        pieces: [
          ['Weapon 1', 'Makeshift Crossbow', 'Adds 3 to 6 Physical Damage'],
          ['Helmet', 'Horned Crown', '+20 to maximum Mana']
        ]
      })
    )
    expect(facts.attributes.str.by).toEqual({ slot: 'Helmet' })
    expect(findings[0]).toMatchObject({ basis: 'broken', attribute: 'int', by: { gem: 'Spark' } })
    expect(findings.filter(({ kind }) => kind === 'attribute')).toHaveLength(1)
  }, 60_000)

  it('is each piece or gem in a Lich of the endgame', async () => {
    const { findings } = await checked(
      build({
        level: 92,
        character: 'className="Witch" ascendClassName="Lich"',
        spec: 'classId="1" ascendClassId="3"',
        gems: [gem('Essence Drain', 18), gem('Contagion', 18)],
        pieces: [
          ['Weapon 1', 'Warmonger Bow', '+50 to maximum Life'],
          ['Body Armour', 'Vile Robe', '+80 to maximum Life'],
          ['Boots', 'Veteran Sabatons', '25% increased Movement Speed']
        ]
      })
    )
    expect(
      findings.flatMap((one) => (one.kind === 'attribute' ? [[one.attribute, one.by]] : []))
    ).toEqual([
      ['str', { slot: 'Boots' }],
      ['dex', { slot: 'Weapon 1' }],
      ['int', { gem: 'Essence Drain' }]
    ])
  }, 60_000)
})
