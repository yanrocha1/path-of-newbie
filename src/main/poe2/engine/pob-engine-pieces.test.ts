import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { optimizeBuild } from './build-optimizer'
import { findPieceTargets } from './build-piece-targets'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'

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

const bow = (name: string, ...mods: string[]): string =>
  ['Rarity: RARE', name, 'Composite Bow', 'Implicits: 0', ...mods].join('\n')

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('pieces the person pasted', () => {
  it('chooses what the budget allows, as good as PoB2 says once it is worn', async () => {
    const isolatedDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-pieces-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    const controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir, workerEntryPath },
      idleTimeoutMs: 0
    })
    try {
      const { data: today } = await controller.loadBuild(BUILD)
      const good = bow('Good', '100% increased Physical Damage')
      const found = await controller.read((send) =>
        optimizeBuild(send, {
          goal: 'damage',
          budget: 10,
          candidates: [
            { raw: good, price: 8 },
            { raw: bow('Dear', '150% increased Physical Damage'), price: 50 },
            { raw: 'Arco Composto' }
          ]
        })
      )
      expect(found?.candidates.map(({ status }) => status)).toEqual([
        'chosen',
        'over-budget',
        'refused'
      ])
      expect(found?.pieces).toMatchObject([{ slot: 'Weapon 1', out: 'Storm Song, Composite Bow' }])

      const alone = found?.candidates[0].alone?.gain.damage ?? 0
      expect((await controller.recalc()).data.stats).toEqual(today.stats)
      const { data: worn } = await controller.swapItem({ slot: 'Weapon 1', raw: good })
      const real = (worn.stats.offence.fullDps ?? 0) / (today.stats.offence.fullDps ?? 1) - 1
      expect(alone).toBeGreaterThan(0.1)
      expect(alone).toBeCloseTo(real, 6)

      await controller.undo()
      const targets = await controller.read((send) => findPieceTargets(send, { goal: 'damage' }))
      expect(targets?.targets[0]?.slot).toBe('Weapon 1')
    } finally {
      await controller.close()
      await rm(isolatedDir, { recursive: true, force: true })
    }
  }, 120_000)
})
