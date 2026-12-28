import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import type { SwapRequest } from '../../../shared/poe2/swap'
import { Poe2BuildStore } from '../build/build-store'
import { parsePob2Xml } from '../build/pob-parser'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { defaultPhaseFromBuild } from '../engine/pob-engine-summary-sync'
import { supportValues } from '../engine/pob-engine-readings'
import { planEngine } from '../plan/plan-engine'
import { feelOf } from '../plan/plan-feel'
import { supportGemReader } from './support-gems'
import { SwapDesk } from './swap-desk'
import { swapEngine } from './swap-engine'

const NODES = [50459, 13828, 1140, 15507, 48401, 10909, 16489, 3492]
const BUILD = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"><PlayerStat stat="Life" value="1"/></Build>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="${NODES.join(',')}"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Lightning Arrow" gemId="Metadata/Items/Gems/SkillGemLightningArrow" skillId="LightningArrowPlayer" variantId="LightningArrow" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill></SkillSet></Skills>
  <Items activeItemSet="1"><Item id="1">Rarity: RARE
Storm Song
Composite Bow
Implicits: 0
45% increased Physical Damage</Item><Item id="2">Rarity: RARE
Full Quiver
Broadhead Quiver
Implicits: 0
Adds 10 to 20 Lightning Damage to Attacks</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/></ItemSet></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

const item = (slot: 'ring1' | 'weapon', itemText: string): Partial<SwapRequest> => ({
  suggestion: { kind: 'item', slot },
  itemText
})
const SWAPS: readonly (readonly [string, Partial<SwapRequest>])[] = [
  ['a ring', item('ring1', 'Rarity: Rare\nNew Loop\nSapphire Ring\n--------\n+55 to maximum Life')],
  ['a mace that empties the other hand', item('weapon', 'Rarity: Rare\nHeavy\nWooden Club')],
  [
    'a support',
    { suggestion: { kind: 'support', skill: 'Lightning Arrow', add: 'Rapid Attacks I' } }
  ]
]

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('swaps with the real engine', () => {
  it('tells the speed lost with a piece, and what a support costs a skill that is not the main', async () => {
    const boots = `<Item id="3">Rarity: RARE
Fast Step
Rawhide Boots
Implicits: 0
30% increased Movement Speed</Item><ItemSet id="1"><Slot name="Boots" itemId="3"/>`
    const second = `</Skill><Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="Contagion" gemId="Metadata/Items/Gems/SkillGemContagion" skillId="ContagionPlayer" variantId="Contagion" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill></SkillSet>`
    const build = BUILD.replace('<ItemSet id="1">', boots).replace('</Skill></SkillSet>', second)
    await withDesk(async (desk) => {
      const slow = await desk.check(
        requestOf({
          suggestion: { kind: 'item', slot: 'boots' },
          itemText: 'Rarity: Rare\nSlow Step\nRawhide Boots\n--------\n+20 to maximum Life'
        })
      )
      expect('card' in slow ? slow.card.worse : slow).toMatchObject([
        { what: 'moveSpeed', before: 1.3, after: 1 }
      ])
      const support = await desk.check(
        requestOf({
          suggestion: { kind: 'support', skill: 'Contagion', add: 'Swift Affliction I' }
        })
      )
      expect('card' in support ? support.card.worse : support).toMatchObject([
        { what: 'duration', skill: 'Contagion', before: 1 }
      ])
      expect(await desk.accept('swap')).toMatchObject({ status: 'accepted' })
    }, build)
  })

  it('warns of a slower or smaller main skill as a step of a plan with the same support does', async () => {
    await withDesk(async (desk, _saved, service) => {
      const values = await service.borrow(async (engine, xml) => {
        await engine.loadBuild(xml)
        return engine.read(supportValues(1))
      })
      if (!values || 'reason' in values) {
        throw new Error('no supports were measured')
      }
      const gems = supportGemReader(getPobEngineResourcePaths().pobRoot)
      const plans = planEngine(service, async () => [...(await gems()).values()])
      const index = values.freeIndex!
      const gainOf = ({ swaps }: (typeof values.supports)[number]) =>
        swaps.find((swap) => swap.index === index)?.gain
      const slower = values.supports.find((one) => (gainOf(one)?.speed ?? 0) < -0.05)!
      const smaller = values.supports.find((one) => (gainOf(one)?.area ?? 0) < -0.05)
      for (const [sign, support] of [['speed', slower] as const, ['area', smaller] as const]) {
        if (!support) {
          continue
        }
        const { name, gemId } = support
        const answer = await desk.check(
          requestOf({ suggestion: { kind: 'support', skill: 'Lightning Arrow', add: name } })
        )
        const phase = defaultPhaseFromBuild(parsePob2Xml(BUILD, { kind: 'code', importedAt: '' }))
        const supports = [{ group: 1, index, gemId }]
        const measured = await plans.gains(BUILD, phase, [{ ...UNCHANGED_PLAN, supports }])
        const [before, after] = measured!.numbers
        const ofPlan = feelOf(
          {
            supports: [{ group: 1, out: null, in: name }],
            pieces: [],
            changes: { gems: [] },
            gain: measured!.gains[0]!
          },
          {
            gainBefore: null,
            before: before!,
            after: after!,
            mainGroup: 1,
            stoppers: await plans.stoppers()
          }
        )
        expect(ofPlan.get(sign)).toBeLessThan(-0.05)
        const ofSwap = 'card' in answer ? (answer.card.feel ?? []) : []
        expect(ofSwap.map((one) => one.sign)).toEqual([...ofPlan.keys()])
        for (const one of ofSwap) {
          expect(one.by).toEqual(one.by === null ? null : expect.closeTo(ofPlan.get(one.sign)!, 6))
        }
      }
    })
  })

  it('warns of a support that ends freezing, which no number tells', async () => {
    await withDesk(async (desk) => {
      const check = async (add: string) =>
        desk.check(requestOf({ suggestion: { kind: 'support', skill: 'Lightning Arrow', add } }))
      expect(await check('Elemental Focus')).toMatchObject({
        card: { feel: [{ sign: 'no-freeze-shock-ignite', by: null }] }
      })
      expect(await check('Rapid Attacks I')).toMatchObject({ card: { feel: [] } })
    })
  })

  it.each(SWAPS)('reads the saved %s as it was measured, and undoes it', async (_name, swap) => {
    await withDesk(async (desk, saved) => {
      const checked = await desk.check(requestOf(swap))
      expect(checked).toMatchObject({ status: 'ready' })
      expect('card' in checked && checked.card).toMatchObject({
        worse: expect.any(Array),
        effectiveLife: { before: expect.any(Number), after: expect.any(Number) },
        chaosImmune: false
      })
      expect(await desk.accept('swap')).toMatchObject({ status: 'accepted' })
      expect(await desk.undo('swap')).toMatchObject({ status: 'undone' })
      expect(await saved()).toBe(BUILD)
    })
  })

  // The engine picks a choice by itself, and drops what hangs from one: the card reads the text.
  it.each([
    ['Deadeye', 'Ranger', 2, 1, '50459,46990', 'Gathering Winds', undefined],
    ['Abyssal Lich', 'Witch', 1, 4, '54447,23710', 'Umbral Well', undefined],
    ['Pathfinder', 'Ranger', 2, 2, '50459,1583', 'Path of the Sorceress', undefined],
    ['Acolyte of Chayula', 'Monk', 10, 3, '74', 'Lucid Dreaming', undefined],
    ['Deadeye', 'Ranger', 2, 1, '50459,46990,3987,30', 'Called Shots', ['Gathering Winds']]
  ])(
    'reads the points of the %s as they were measured, and undoes them',
    async (name, className, classId, ascendancy, nodes, add, remove) => {
      const build = BUILD.replace(
        'className="Ranger"',
        `className="${className}" ascendClassName="${name}"`
      )
        .replace(
          'classId="2" ascendClassId="1"',
          `classId="${classId}" ascendClassId="${ascendancy}"`
        )
        .replace(NODES.join(','), nodes)
      await withDesk(async (desk, saved) => {
        const checked = await desk.check(
          requestOf({ suggestion: { kind: 'point', add, ...(remove ? { remove } : {}) } })
        )
        expect(checked).toMatchObject({ status: 'ready', card: { points: { ascendancy: {} } } })
        expect(await desk.accept('swap')).toMatchObject({ status: 'accepted' })
        expect(await saved()).not.toBe(build)
        expect(await desk.undo('swap')).toMatchObject({ status: 'undone' })
        expect(await saved()).toBe(build)
      }, build)
    }
  )

  it('gives back the swaps being tried after a card borrows the engine', async () => {
    await withDesk(async (desk, _saved, service) => {
      const life = async (raw: string): Promise<number | null> => {
        const tried = await service.swapItem({ slot: 'Ring 1', raw })
        return tried.status === 'calculated' ? tried.stats.resources.life : null
      }
      const ring = (bonus: number): string =>
        `Rarity: RARE\nTried Loop\nSapphire Ring\nImplicits: 0\n+${bonus} to maximum Life`
      const saved = await service.getCalculated()
      const tried = await life(ring(40))
      const support = SWAPS.find(([name]) => name === 'a support')![1]
      expect(await desk.check(requestOf(support))).toMatchObject({ status: 'ready' })
      await life(ring(70))
      const back = await service.undo()
      expect(back).toMatchObject({ status: 'calculated', stats: { resources: { life: tried } } })
      expect(await service.undo()).toMatchObject({
        stats: { resources: saved.status === 'calculated' ? saved.stats.resources : null }
      })
    })
  })

  it.each(['str', 'dex', 'int'] as const)(
    'reads a way with %s points the same',
    async (attribute) => {
      await withDesk(async (desk, _saved, service) => {
        const tree = await service.getTreeData('1_0')
        const names = Object.values(tree?.nodes ?? {})
          .filter(({ kind, ascendancy }) => kind === 'notable' && !ascendancy)
          .map(({ name }) => name)
        for (const add of names) {
          const answer = await desk.check(
            requestOf({ suggestion: { kind: 'point', add }, attribute })
          )
          if ('card' in answer && answer.card.points?.attributes) {
            expect(await desk.accept('swap')).toMatchObject({ status: 'accepted' })
            return
          }
        }
        throw new Error('no way with an attribute point')
      })
    }
  )
})

const requestOf = (swap: Partial<SwapRequest>): SwapRequest => ({
  id: 'swap',
  suggestion: { kind: 'item', slot: 'ring1' },
  itemText: null,
  attribute: null,
  calculate: true,
  ...swap
})

async function withDesk(
  run: (
    desk: SwapDesk,
    saved: () => Promise<string | null>,
    service: PobEngineService
  ) => Promise<void>,
  build = BUILD
): Promise<void> {
  const root = await mkdtemp(path.join(tmpdir(), 'poe2-swap-engine-'))
  const store = new Poe2BuildStore({ userDataDir: root })
  await store.importText(build, 'invented.xml')
  const paths = getPobEngineResourcePaths()
  const service = new PobEngineService({
    buildStore: store,
    resourcePaths: {
      ...paths,
      workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
    },
    controllerOptions: { idleTimeoutMs: 0 }
  })
  const desk = new SwapDesk({
    store,
    engine: swapEngine(service),
    readSupports: supportGemReader(paths.pobRoot),
    readTree: (version) => service.getTreeData(version)
  })
  try {
    await run(desk, () => new Poe2BuildStore({ userDataDir: root }).getCurrentXml(), service)
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
}
