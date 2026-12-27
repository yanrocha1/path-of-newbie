import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { supportValues, treeUpgrades } from './pob-engine-readings'

const gem = (name: string, id: string): string =>
  `<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" skillId="${id}Player" variantId="${id}" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/>`

/** The wand grants a skill, which comes first in the list and moves the others when it goes away. */
const WITH_A_GRANTED_SKILL = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Witch" mainSocketGroup="2" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="W" treeVersion="1_0" classId="1" ascendClassId="0" nodes="54447"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1">
    <Skill enabled="true" mainActiveSkill="1" slot="Weapon 1" source="Item:1:Item, Withered Wand">
      <Gem nameSpec="Chaos Bolt" skillId="WeaponGrantedChaosboltPlayer" level="10" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/>
    </Skill>
    <Skill enabled="true" mainActiveSkill="1">${gem('Spark', 'Spark')}</Skill>
  </SkillSet></Skills>
  <Items activeItemSet="1">
    <Item id="1">
Rarity: NORMAL
Withered Wand
Item Level: 60
Implicits: 1
Grants Skill: Level 10 Chaos Bolt
    </Item>
    <ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet>
    <ItemSet id="2"/>
  </Items>
</PathOfBuilding2>`

const WITH_ANOTHER_SKILL = WITH_A_GRANTED_SKILL.replace(
  '</SkillSet>',
  `<Skill enabled="true" mainActiveSkill="1">${gem('Frost Bomb', 'FrostBomb')}</Skill></SkillSet>`
)

/** The skill of a piece that was taken off stays in the file, and is not there for the engine. */
const WITH_A_SKILL_THAT_LEFT = WITH_ANOTHER_SKILL.replace(
  '<Skill enabled',
  `<Skill enabled="true" mainActiveSkill="1" slot="Weapon 2" source="Item:7:Old, Focus">
      <Gem nameSpec="Heart of Ice" skillId="HeartOfIcePlayer" level="10" quality="0" count="1" enabled="true"/>
    </Skill><Skill enabled`
).replace('mainSocketGroup="2"', 'mainSocketGroup="3"')

/** Memory ends in the middle of what PoB calculates at level 13. */
const harnessThatFails = (harnessPath: string): string => `
dofile([[${harnessPath}]])
local real = launch.main.OnFrame
launch.main.OnFrame = function(self, ...)
  local build = self.modes["BUILD"]
  if build and build.buildFlag and build.characterLevel == 13 then error("not enough memory", 0) end
  return real(self, ...)
end`

/** Its last passives unlock another, that nobody took. */
const THAT_UNLOCKS_A_PASSIVE = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="40" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="0" nodes="50459,56651,38143,43746,16460,24825,29479,50469,32701,26598,14658,12253,32183,49996,33463,58593,26556,59657,18314,60239,49356"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1">${gem('Lightning Arrow', 'LightningArrow')}</Skill></SkillSet></Skills>
  <Items activeItemSet="1"><ItemSet id="1"/></Items>
</PathOfBuilding2>`

const STAGE = { spec: 1, skillSet: 1, itemSet: 1, mainSocketGroup: 2, level: 60 }

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('the stages of a build in one process', () => {
  let isolatedDir: string
  let engine: PobEngineController

  beforeEach(async () => {
    isolatedDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-stages-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    engine = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir, workerEntryPath },
      idleTimeoutMs: 0
    })
  })
  afterEach(async () => {
    await engine.close()
    await rm(isolatedDir, { recursive: true, force: true })
  })

  it('gives a stage the same numbers whichever stage was seen before', async () => {
    await engine.loadBuild(WITH_A_GRANTED_SKILL)
    const first = (await engine.selectPhase(STAGE)).data.stats
    expect(first.offence.combinedDps).toBeGreaterThan(0)
    await engine.selectPhase({ ...STAGE, itemSet: 2 })
    expect((await engine.selectPhase(STAGE)).data.stats.offence).toEqual(first.offence)
  }, 60_000)

  it('goes by the skill the file names, also after one whose piece is gone', async () => {
    const { data } = await engine.loadBuild(WITH_A_SKILL_THAT_LEFT)
    expect(data.stats.phase).toMatchObject({ mainSkill: 'Spark', mainSocketGroup: 3 })
    const stage = (await engine.selectPhase({ ...STAGE, mainSocketGroup: 3 })).data.stats
    expect(stage.phase).toMatchObject({ mainSkill: 'Spark', mainSocketGroup: 3 })
  }, 60_000)

  it('finds each skill in its place of the file, whichever stage was seen before', async () => {
    const skillOf = async (itemSet: number, mainSocketGroup: number): Promise<string> =>
      (await engine.selectPhase({ ...STAGE, itemSet, mainSocketGroup })).data.stats.phase.mainSkill
    await engine.loadBuild(WITH_ANOTHER_SKILL)
    await skillOf(1, 1)
    const supports = await engine.read(supportValues(1))
    // Without the wand there is no Chaos Bolt: the next skill of the file goes in its place.
    expect(await skillOf(2, 1)).toBe('Spark')
    expect(await skillOf(1, 1)).toBe('Chaos Bolt')
    expect(await skillOf(2, 1)).toBe('Spark')
    expect(await skillOf(1, 3)).toBe('Frost Bomb')
    await skillOf(1, 1)
    expect(await engine.read(supportValues(1))).toEqual(supports)
  }, 60_000)

  it('never gives the numbers of the stage before when memory ends in this one', async () => {
    const { pobRoot, harnessPath: real } = getPobEngineResourcePaths()
    const harnessPath = path.join(isolatedDir, 'fails.lua')
    await writeFile(harnessPath, harnessThatFails(real))
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    await engine.close()
    engine = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir, workerEntryPath },
      idleTimeoutMs: 0
    })
    await engine.loadBuild(WITH_A_GRANTED_SKILL)
    await engine.selectPhase(STAGE)
    await expect(engine.selectPhase({ ...STAGE, level: 13 })).rejects.toThrow('not enough memory')
    expect(engine.getStatus().running).toBe(false)
  }, 60_000)

  it('reads the tree of who took what unlocks a passive, and not the passive', async () => {
    await engine.loadBuild(THAT_UNLOCKS_A_PASSIVE)
    const read = await engine.read(treeUpgrades)
    expect(read?.values.removes.length).toBeGreaterThan(0)
    expect(read?.values.removes.flatMap(({ nodes }) => nodes)).not.toContain(42078)
  }, 60_000)

  it('does not pile up what each stage leaves behind', async () => {
    await engine.loadBuild(WITH_A_GRANTED_SKILL)
    await engine.selectPhase(STAGE)
    let mostMB = 0
    for (let times = 0; times < 60; times += 1) {
      const { mem } = await engine.selectPhase({ ...STAGE, itemSet: 1 + (times % 2) })
      mostMB = Math.max(mostMB, (mem?.luaMemKB ?? 0) / 1024)
    }
    expect(mostMB).toBeGreaterThan(0)
    expect(mostMB).toBeLessThan(330)
  }, 60_000)
})
