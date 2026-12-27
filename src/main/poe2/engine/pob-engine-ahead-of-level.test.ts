import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import { findPieceWishes } from './build-piece-wishes'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { normalizeTreeModel } from './pob-engine-plan-values'

const BUILD = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828,1140,15507,48401,10909,16489,3492"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" slot="" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Lightning Arrow" gemId="Metadata/Items/Gems/SkillGemLightningArrow" skillId="LightningArrowPlayer" variantId="LightningArrow" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill></SkillSet></Skills>
  <Items activeItemSet="1"><Item id="1">Rarity: RARE
Storm Song
Composite Bow
Implicits: 0
45% increased Physical Damage</Item>
<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet></Items>
</PathOfBuilding2>`

const ABOVE = `Item Class: Bows
Rarity: Rare
Later Song
Composite Bow
--------
Requires: Level 72
--------
Item Level: 75
--------
150% increased Physical Damage`

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('the numbers with a piece above the level', () => {
  it('come only when asked for, and the next question refuses the piece again', async () => {
    const isolatedDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-ahead-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    const controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir, workerEntryPath },
      idleTimeoutMs: 0
    })
    const plan = { ...UNCHANGED_PLAN, items: [{ slot: 'Weapon 1', raw: ABOVE }] }
    const damage = async (rest: { plan: typeof plan | typeof UNCHANGED_PLAN; ahead?: true }) => {
      const params = { cursor: Number.MAX_SAFE_INTEGER, ...rest }
      const model = await controller.read(async (send) =>
        normalizeTreeModel(await send({ op: 'nodeEffects', params }))
      )
      return model?.values?.before.damage ?? null
    }
    try {
      await controller.loadBuild(BUILD)
      const today = await damage({ plan: UNCHANGED_PLAN })
      await expect(damage({ plan })).rejects.toThrow()
      expect(await damage({ plan, ahead: true })).toBeGreaterThan((today ?? Infinity) * 1.1)
      await expect(damage({ plan })).rejects.toThrow()

      // The one of the build is there before the person can wear it, and is not a new one.
      await controller.selectPhase({ level: 3 })
      const wishes = await controller.read((send) =>
        findPieceWishes(send, { slot: 'Weapon 1', level: 3 })
      )
      expect(wishes?.status).toBe('wishes')
      expect(wishes?.wishes.length).toBeGreaterThan(0)
      await expect(damage({ plan })).rejects.toThrow()
    } finally {
      await controller.close()
      await rm(isolatedDir, { recursive: true, force: true })
    }
  }, 120_000)
})
