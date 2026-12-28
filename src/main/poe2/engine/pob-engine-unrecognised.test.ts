import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { calculatedNumbersSummary } from '../../../shared/poe2/build/summary-numbers'
import { readCopiedPiece } from './build-copied-piece'
import { buildCheckUp } from './pob-engine-check-up'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'

const item = (id: number, base: string): string =>
  `<Item id="${id}">Rarity: RARE\nOld Thing\n${base}\nImplicits: 0\n+50 to maximum Life</Item>`
const gem = (name: string, more = ''): string =>
  `<Gem nameSpec="${name}" level="5" quality="0" enabled="true" ${more}/>`

/** A build as another version of Path of Building, or of the game, could have written it. */
const BUILD = `<?xml version="1.0"?>
<PathOfBuilding2>
  <Build level="80" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1">
    <Spec title="First" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828,999999">
      <Sockets><Socket nodeId="61419" itemId="5"/><Socket nodeId="7960" itemId="77"/></Sockets>
    </Spec>
    <Spec title="Second" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true">${gem('Lightning Arrow')}${gem('Arrow Never Made')}</Skill>
      <Skill enabled="true">${gem('Turned Off Never Made').replace('enabled="true"', 'enabled="false"')}</Skill>
      <Skill enabled="false">${gem('Of A Skill Turned Off')}</Skill>
    </SkillSet>
    <SkillSet id="2"><Skill enabled="true">${gem('Lightning Arrow')}</Skill></SkillSet>
  </Skills>
  <Items activeItemSet="1">
${item(1, 'Shield Never Made')}
${item(2, 'Rusted Cuirass')}
${item(3, 'Sapphire Ring')}
${item(5, 'Jewel Never Made')}
    <ItemSet id="1">
      <Slot name="Weapon 2" itemId="1"/><Slot name="Body Armour" itemId="2"/>
      <Slot name="Ring 1" itemId="88"/><Slot name="Ring 2" itemId="0"/>
    </ItemSet>
    <ItemSet id="2"><Slot name="Body Armour" itemId="2"/><Slot name="Ring 1" itemId="3"/></ItemSet>
  </Items>
</PathOfBuilding2>`

describe.runIf(process.platform === 'win32')('what the engine does not know', () => {
  let folder: string
  let controller: PobEngineController

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-unrecognised-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    controller = new PobEngineController({
      spawnConfig: {
        pobRoot,
        harnessPath,
        isolatedDir: folder,
        workerEntryPath: path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
      },
      idleTimeoutMs: 0
    })
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it('is said of the stage in use, and of a piece only while none takes its place', async () => {
    const loaded = await controller.loadBuild(BUILD)
    // The tree did not take the jewel's socket yet, so the jewel would not count anyway.
    const shield = { place: 'Weapon 2', id: '1' }
    expect(loaded.data.stats.unrecognised?.pieces).toEqual([shield])
    const taken = await controller.swapNode({ nodeId: 61419, action: 'alloc' })
    // An item the file no longer has was taken off by the person: nothing is missing there.
    expect(taken.data.stats.unrecognised).toEqual({
      pieces: [{ place: 'Jewel 61419', id: '5' }, shield],
      gems: ['Arrow Never Made'],
      points: [999999]
    })
    // The AI hears of them without a word the file wrote.
    const said = JSON.stringify(calculatedNumbersSummary(taken.data.stats))
    expect(said).toContain(
      '"itemsIn":["a jewel in the tree","Weapon 2"],"gems":1,"passivePoints":1'
    )
    expect(said).not.toMatch(/Never Made|999999|61419/)
    const copied = [
      'Item Class: Shields',
      'Rarity: Rare',
      'New Thing',
      'Braced Tower Shield',
      '--------',
      'Item Level: 75',
      '--------',
      '+90 to maximum Life'
    ].join('\r\n')
    const read = await controller.read((send) => readCopiedPiece(send, copied))
    expect(read?.judged.places[0]).toMatchObject({ slot: 'Weapon 2', out: null })
    expect(read?.numbers?.unknownPlaces).toContain('Weapon 2')
    const checkUp = await controller.read(buildCheckUp)
    expect(JSON.stringify(checkUp)).not.toContain('Weapon 2')
    const raw = 'Rarity: RARE\nNew Thing\nBraced Tower Shield\nImplicits: 0\n+90 to maximum Life'
    const tried = await controller.swapItem({ slot: 'Weapon 2', raw })
    expect(tried.data.stats.unrecognised?.pieces).toEqual([{ place: 'Jewel 61419', id: '5' }])
    const other = await controller.selectPhase({ spec: 2, itemSet: 2, skillSet: 2 })
    expect(other.data.stats.unrecognised).toBeUndefined()
  }, 60_000)
})
