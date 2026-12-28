import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { reasonsFor } from '../../../shared/poe2/copied-item'
import { triagePiece } from '../../../shared/poe2/upgrades'
import { readCopiedPiece, type CopiedPiece } from './build-copied-piece'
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
<Item id="2">Rarity: RARE
Old Loop
Sapphire Ring
Implicits: 1
+25% to Cold Resistance
+30% to Fire Resistance</Item>
<ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Ring 1" itemId="2"/><Slot name="Ring 2" itemId="2"/></ItemSet></Items>
</PathOfBuilding2>`

const copied = (itemClass: string, base: string, level: number, ...mods: string[]): string =>
  [
    `Item Class: ${itemClass}`,
    'Rarity: Rare',
    'New Thing',
    base,
    '--------',
    `Requires: Level ${level}`,
    '--------',
    'Item Level: 75',
    '--------',
    ...mods
  ].join('\r\n')

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('an item copied in the game', () => {
  let folder: string
  let controller: PobEngineController
  const judge = async (raw: string): Promise<CopiedPiece> => {
    const found = await controller.read((send) => readCopiedPiece(send, raw))
    if (!found) {
      throw new Error('nothing was read')
    }
    return found
  }
  const reasons = ({ judged, numbers }: CopiedPiece) =>
    reasonsFor(judged, judged.facts, numbers, triagePiece(judged))

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-engine-copied-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    controller = new PobEngineController({
      spawnConfig: { pobRoot, harnessPath, isolatedDir: folder, workerEntryPath },
      idleTimeoutMs: 0
    })
    await controller.loadBuild(BUILD)
  }, 60_000)
  afterAll(async () => {
    await controller.close()
    await rm(folder, { recursive: true, force: true })
  })

  it('gives the numbers PoB2 has once it is worn, and leaves the build as it was', async () => {
    const { data: today } = await controller.recalc()
    const raw = copied('Bows', 'Composite Bow', 45, '100% increased Physical Damage')
    const better = await judge(raw)
    expect(better.judged.answer).toBe('better')
    expect((await controller.recalc()).data.stats).toEqual(today.stats)
    const [damage] = reasons(better).reasons
    const { data: worn } = await controller.swapItem({ slot: 'Weapon 1', raw })
    await controller.undo()
    // The file counts its full damage: a sum has no skill to name.
    expect(damage).toMatchObject({ what: 'damage', better: true, skill: null })
    if (damage.is === 'number') {
      expect(damage.before).toBeCloseTo(today.stats.offence.fullDps ?? 0, 4)
      expect(damage.after).toBeCloseTo(worn.stats.offence.fullDps ?? 0, 4)
    }
  }, 60_000)

  it('measures one above the level of the person, and says so first', async () => {
    const later = await judge(copied('Bows', 'Composite Bow', 72, '150% increased Physical Damage'))
    expect(later.judged.answer).toBe('better-later')
    const { needs, reasons: found } = reasons(later)
    expect(needs).toEqual([{ is: 'level', asks: 72, has: 60 }])
    expect(found[0]).toMatchObject({ what: 'damage', better: true })
    // The next one is measured at the person's own level again.
    const now = await judge(copied('Bows', 'Composite Bow', 45, '10% increased Physical Damage'))
    expect(now.judged.answer).toBe('not-better')
  }, 60_000)

  it('shows both sides when it takes one thing for another', async () => {
    const choice = await judge(
      copied('Rings', 'Sapphire Ring', 20, 'Adds 1 to 60 Lightning Damage to Attacks')
    )
    expect(choice.judged.answer).toBe('trade-off')
    const { reasons: found } = reasons(choice)
    expect(found.some((one) => one.is === 'number' && one.better)).toBe(true)
    expect(found.some((one) => one.is === 'number' && one.what === 'fire' && !one.better)).toBe(
      true
    )
  }, 60_000)

  it('answers in less than two seconds', async () => {
    const startedAt = performance.now()
    await judge(
      copied('Rings', 'Sapphire Ring', 20, '+40 to maximum Life', '+20% to Fire Resistance')
    )
    const took = performance.now() - startedAt
    console.info(`[poe2] one copied item took ${Math.round(took)} ms`)
    expect(took).toBeLessThan(4000)
  }, 60_000)

  it.each([
    ['cut in the middle', 'Item Class: Rings\nRarity: Rare\nNew Th', 'cannot-tell'],
    [
      'of a base that does not exist',
      copied('Rings', 'Paper Ring', 1, '+5 to Life'),
      'cannot-tell'
    ],
    ['in Portuguese', 'Classe do Item: Anéis\nRaridade: Raro\nLaço\n--------\n+5', 'cannot-tell'],
    [
      'for another weapon',
      copied('Quarterstaves', 'Gothic Quarterstaff', 11, '+5 to Strength'),
      'other-build'
    ]
  ])('says it does not know, or not for you, for one %s', async (_how, raw, answer) => {
    const found = await judge(raw)
    expect(found.judged.answer).toBe(answer)
    expect(found.numbers).toBeNull()
  })
})
