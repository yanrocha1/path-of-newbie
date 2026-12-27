import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { Poe2PhaseCalculationResult } from '../../../shared/poe2/engine'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { PobEngineService } from './pob-engine-service'

type Calculated = Extract<Poe2PhaseCalculationResult, { status: 'calculated' }>

const SETS = { spec: 1, itemSet: 1, skillSet: 1, configSet: 1 }

function buildXml(parts: {
  className: string
  tree: string
  skills?: string
  items?: string
  slots?: string
}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="${parts.className}" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Tree activeSpec="1">${parts.tree}</Tree>
  <Skills activeSkillSet="1"><SkillSet id="1">${parts.skills ?? ''}</SkillSet></Skills>
  <Items activeItemSet="1">${parts.items ?? ''}<ItemSet id="1">${parts.slots ?? ''}</ItemSet></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`
}

function gem(name: string, skillId: string, includeInFullDps: boolean): string {
  const id = name.replaceAll(' ', '')
  return `<Skill enabled="true" slot="" mainActiveSkill="1" includeInFullDPS="${includeInFullDps}"><Gem nameSpec="${name}" gemId="Metadata/Items/Gems/SkillGem${id}" skillId="${skillId}" variantId="${id}" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill>`
}

async function withEngine(
  xml: string,
  run: (service: PobEngineService) => Promise<void>
): Promise<void> {
  const root = await mkdtemp(path.join(tmpdir(), 'poe2-engine-simulation-'))
  const buildStore = new Poe2BuildStore({ userDataDir: root })
  await buildStore.importCode(deflateSync(Buffer.from(xml)).toString('base64url'))
  const service = new PobEngineService({
    buildStore,
    resourcePaths: {
      ...getPobEngineResourcePaths(),
      workerEntryPath: path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    },
    controllerOptions: { idleTimeoutMs: 0 }
  })
  try {
    await run(service)
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
}

function calculated(result: Poe2PhaseCalculationResult): Calculated {
  if (result.status !== 'calculated') {
    throw new Error(`not calculated: ${JSON.stringify(result)}`)
  }
  return result
}

const numbers = (result: Poe2PhaseCalculationResult): object => {
  const { stats, phaseKey } = calculated(result)
  return { stats, phaseKey }
}

const RANGER_NODES = [50459, 13828, 1140, 15507, 48401, 10909, 16489, 3492]

const RANGER = buildXml({
  className: 'Ranger',
  tree: `<Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="${RANGER_NODES.join(',')}"/>`,
  skills: gem('Lightning Arrow', 'LightningArrowPlayer', true),
  items: `<Item id="1">Rarity: RARE
Storm Song
Composite Bow
Implicits: 0
45% increased Physical Damage</Item>
<Item id="2">Rarity: RARE
Full Quiver
Broadhead Quiver
Implicits: 0
Adds 10 to 20 Lightning Damage to Attacks</Item>`,
  slots: '<Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/>'
})

const MACE = `Rarity: RARE
Heavy Thing
Wooden Club
Implicits: 0`

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('PoB engine simulations', () => {
  it('undoes exactly what was simulated, and never the choice of stage', async () => {
    await withEngine(RANGER, async (service) => {
      await service.selectPhase({ ...SETS, level: 24 })
      const stage = await service.selectPhase({ ...SETS, level: 60 })
      expect(calculated(stage).stats.phase.level).toBe(60)
      expect(numbers(await service.undo())).toEqual(numbers(stage))
      expect(numbers(await service.undo())).toEqual(numbers(stage))

      // Straight after choosing a stage, with no undo in between.
      const bare = await service.swapItem({ slot: 'Weapon 1', itemId: 0 })
      expect(bare.phaseKey).toBe(`${stage.phaseKey}:sim`)
      expect(numbers(await service.undo())).toEqual(numbers(stage))

      // The mace takes the quiver out of the other hand.
      await service.swapItem({ slot: 'Weapon 1', itemId: 0 })
      const mace = await service.swapItem({ slot: 'Weapon 1', raw: MACE })
      expect(calculated(mace).phaseKey).toBe(`${stage.phaseKey}:sim`)
      expect((await service.undo()).phaseKey).toBe(`${stage.phaseKey}:sim`)
      expect(numbers(await service.undo())).toEqual(numbers(stage))

      // Removing a passive removes everything that hangs from it.
      let removedMoreThanOne = 0
      for (const nodeId of RANGER_NODES) {
        const without = calculated(await service.swapNode({ nodeId, action: 'dealloc' }))
        const removed =
          calculated(stage).stats.phase.allocatedNodeCount - without.stats.phase.allocatedNodeCount
        removedMoreThanOne += removed > 1 ? 1 : 0
        expect(numbers(await service.undo())).toEqual(numbers(stage))
      }
      expect(removedMoreThanOne).toBeGreaterThan(0)

      expect((await service.swapItem({ slot: 'Weapon 1', raw: 'nonsense' })).status).not.toBe(
        'calculated'
      )
      expect(numbers(await service.undo())).toEqual(numbers(stage))
    })
  }, 60_000)

  it('keeps each answer with its own stage when several are asked at once', async () => {
    await withEngine(RANGER, async (service) => {
      const at29 = await service.selectPhase({ ...SETS, level: 29 })
      const [swap, at30, undone] = await Promise.all([
        service.swapItem({ slot: 'Weapon 1', itemId: 0 }),
        service.selectPhase({ ...SETS, level: 30 }),
        service.undo()
      ])
      expect(swap.phaseKey).toBe(`${at29.phaseKey}:sim`)
      expect(calculated(swap).stats.phase.level).toBe(29)
      expect(calculated(at30).stats.phase.level).toBe(30)
      expect(calculated(at30).stats.offence.totalDps).toBeGreaterThan(
        calculated(swap).stats.offence.totalDps ?? 0
      )
      expect(numbers(undone)).toEqual(numbers(at30))
    })
  }, 60_000)

  it('puts a skill that comes with the weapon back in its place', async () => {
    // As PoB saves it: the weapon's own skill first, then the person's.
    const fromWand = `<Skill enabled="true" slot="Weapon 1" source="Item:1:Test Wand, Withered Wand" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Chaos Bolt" skillId="WeaponGrantedChaosboltPlayer" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill>`
    const xml = buildXml({
      className: 'Witch',
      tree: '<Spec title="M" treeVersion="1_0" classId="1" ascendClassId="3" nodes=""/>',
      skills: `${fromWand}${gem('Fireball', 'FireballPlayer', false)}${gem('Frostbolt', 'FrostboltPlayer', false)}`,
      items:
        '<Item id="1">Rarity: RARE\nTest Wand\nWithered Wand\nImplicits: 1\nGrants Skill: Level 12 Chaos Bolt</Item>',
      slots: '<Slot name="Weapon 1" itemId="1"/>'
    })
    await withEngine(xml, async (service) => {
      const stage = await service.selectPhase({ ...SETS, level: 60, mainSocketGroup: 1 })
      expect(calculated(stage).stats.phase.mainSkill).toBe('Chaos Bolt')
      const without = await service.swapItem({ slot: 'Weapon 1', itemId: 0 })
      expect(calculated(without).stats.phase.mainSkill).toBe('Fireball')
      expect(numbers(await service.undo())).toEqual(numbers(stage))
      expect(numbers(await service.swapItem({ slot: 'Weapon 1', itemId: 0 }))).toEqual(
        numbers(without)
      )
      expect(numbers(await service.undo())).toEqual(numbers(stage))
    })
  }, 60_000)

  it('says whose damage each number is', async () => {
    const own = (full: boolean): string => gem('Fireball', 'FireballPlayer', full)
    const minion = (full: boolean): string =>
      gem('Skeletal Sniper', 'SummonSkeletalSnipersPlayer', full)
    const cases = [
      [own(true), 'player', 'player'],
      [minion(true), 'minion', 'minion'],
      [own(true) + minion(true), 'player', 'mixed'],
      [minion(true) + own(true), 'minion', 'mixed'],
      [own(false) + minion(true), 'player', 'minion'],
      [minion(false) + own(true), 'minion', 'player']
    ] as const
    for (const [skills, damageSource, fullDpsSource] of cases) {
      const xml = buildXml({
        className: 'Witch',
        tree: '<Spec title="M" treeVersion="1_0" classId="1" ascendClassId="3" nodes=""/>',
        skills,
        items: '<Item id="1">Rarity: RARE\nTest Sceptre\nRattling Sceptre\nImplicits: 0</Item>',
        slots: '<Slot name="Weapon 1" itemId="1"/>'
      })
      await withEngine(xml, async (service) => {
        const { offence } = calculated(
          await service.selectPhase({ ...SETS, level: 60, mainSocketGroup: 1 })
        ).stats
        expect(offence).toMatchObject({ damageSource, fullDpsSource })
        expect(offence.combinedDps).toBeGreaterThan(0)
        expect(offence.fullDps).toBeGreaterThan(0)
      })
    }
  }, 120_000)

  it.each(['0_2', '0_4', '0_5', '1_0'])(
    'doubles only the jewel inside Crystalline Phylactery, tree %s',
    async (treeVersion) => {
      const jewel = 'Rarity: RARE\nTest\nSapphire\nImplicits: 0\n+10% to Fire Resistance'
      const xml = buildXml({
        className: 'Witch',
        tree: `<Spec title="P" treeVersion="${treeVersion}" classId="1" ascendClassId="3" nodes="23710,58751,17788"/>`
      })
      await withEngine(xml, async (service) => {
        const fire = (result: Poe2PhaseCalculationResult): number =>
          calculated(result).stats.resistances.fire.value ?? 0
        const empty = await service.selectPhase({ ...SETS, level: 60 })
        const inside = await service.swapItem({ slot: 'Jewel 17788', raw: jewel })
        expect(fire(inside) - fire(empty)).toBe(20)
        // The jewel stays in a socket the character no longer has.
        const lost = await service.swapNode({ nodeId: 17788, action: 'dealloc' })
        expect(fire(lost)).toBe(fire(empty))
        expect(numbers(await service.undo())).toEqual(numbers(inside))
        expect(numbers(await service.undo())).toEqual(numbers(empty))
        // An ordinary socket gives the jewel as written.
        const socket = await service.swapNode({ nodeId: 61419, action: 'alloc' })
        const outside = await service.swapItem({ slot: 'Jewel 61419', raw: jewel })
        expect(fire(outside) - fire(socket)).toBe(10)
      })
    },
    60_000
  )
})
