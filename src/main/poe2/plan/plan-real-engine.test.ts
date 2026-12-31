import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2OptimizedBuild,
  type Poe2PlanStep
} from '../../../shared/poe2/engine'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { readPieces, supportValues, treeModel } from '../engine/pob-engine-readings'
import { PobEngineService } from '../engine/pob-engine-service'
import { defaultPhaseFromBuild } from '../engine/pob-engine-summary-sync'
import { HAMMER_WARRIOR, POISON_RANGER } from '../engine/wish-builds.test-support'
import { supportGemReader } from '../swap/support-gems'
import { planEngine, type PlanEngine } from './plan-engine'
import { differing, makePlan } from './plan-making'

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
Adds 10 to 20 Lightning Damage to Attacks</Item><Item id="3">Rarity: RARE
Old Coat
Leather Vest
Sockets: S S
Implicits: 0
+40 to maximum Life</Item><Item id="4">Rarity: RARE
Old Charm
Crimson Amulet
Implicits: 0
+10 to maximum Life</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/><Slot name="Body Armour" itemId="3"/><Slot name="Amulet" itemId="4"/></ItemSet></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

const RING = 'Rarity: RARE\nNew Loop\nSapphire Ring\nImplicits: 0\n+55 to maximum Life'
const JEWEL = 'Rarity: RARE\nNew Eye\nEmerald\nImplicits: 0\n12% increased Lightning Damage'

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('a step of a plan with the real engine', () => {
  let root: string
  let store: Poe2BuildStore
  let service: PobEngineService
  let engine: PlanEngine
  const read = async <T>(
    ask: Parameters<Parameters<Parameters<PobEngineService['borrow']>[0]>[0]['read']>[0]
  ): Promise<T> =>
    (await service.borrow(async (one, xml) => {
      await one.loadBuild(xml)
      return one.read(ask)
    })) as T

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'poe2-plan-engine-'))
    store = new Poe2BuildStore({ userDataDir: root })
    await store.importText(BUILD, 'invented.xml')
    const paths = getPobEngineResourcePaths()
    service = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...paths,
        workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    const gems = supportGemReader(paths.pobRoot)
    engine = planEngine(service, async () => [...(await gems()).values()])
  })
  afterAll(async () => {
    await service.close()
    await rm(root, { recursive: true, force: true })
  })

  it('reads the same from the file as it was measured, with every kind of change in it', async () => {
    const [jewel] = await read<Awaited<ReturnType<typeof readPieces>>>((send) =>
      readPieces(send, [JEWEL])
    )
    const socket = jewel!.places.toSorted((a, b) => a.path.length - b.path.length)[0]!
    const model = (await read<Awaited<ReturnType<ReturnType<typeof treeModel>>>>(
      treeModel(UNCHANGED_PLAN)
    ))!
    const attributes = model.nodes.filter(({ attribute, options }) => attribute ?? options)
    const onWay = attributes.filter(({ id }) => socket.path.includes(id))
    const today = attributes.find(({ taken }) => taken)
    const values = (await read<Awaited<ReturnType<ReturnType<typeof supportValues>>>>(
      supportValues(1, false)
    ))!
    const support = values.supports.find(({ name }) => name === 'Rapid Attacks I')!
    const changes: Poe2BuildPlan = {
      ...UNCHANGED_PLAN,
      items: [
        { slot: 'Ring 1', raw: RING },
        { slot: socket.slot, raw: JEWEL }
      ],
      runes: [{ slot: 'Body Armour', socket: 1, rune: 'Lesser Body Rune' }],
      anoint: 'Careful Aim',
      supports: [{ group: 1, index: values.freeIndex!, gemId: support.gemId }],
      add: socket.path,
      attributes: [
        ...onWay.map(({ id }) => ({ id, attribute: 'Dexterity' as const })),
        ...(today ? [{ id: today.id, attribute: 'Intelligence' as const }] : [])
      ]
    }
    const phase = defaultPhaseFromBuild(
      (await new Poe2BuildStore({ userDataDir: root }).getCurrent())!
    )
    const numbers = await engine.numbers(BUILD, phase, [changes])
    const written = await engine.write(BUILD, BUILD, phase, changes)
    if ('reason' in numbers || 'reason' in written) {
      throw new Error(JSON.stringify([numbers, written]))
    }
    const [before, after] = numbers.numbers
    const gained = await engine.gains(BUILD, phase, [changes])
    expect(differing(gained?.numbers[1] ?? {}, after!)).toEqual([])
    expect(gained?.gains[0]?.damage).toBeCloseTo(after!.damage! / before!.damage! - 1, 3)
    expect(differing(before!, written.before.watched.now)).toEqual([])
    expect(differing(after!, written.after.watched.now)).toEqual([])
    expect(differing(before!, after!)).toEqual(expect.arrayContaining(['damage', '=Life']))
    expect(written.xml).toContain('Allocates Careful Aim')
    expect(written.xml).toContain('Lesser Body Rune')
    expect(written.xml).toMatch(
      new RegExp(`<Socket nodeId="${socket.path.at(-1)}" itemId="\\d+"/>`)
    )
  }, 120_000)

  it('measures what a plan gives on its own build, whatever takes the engine meanwhile', async () => {
    const phase = defaultPhaseFromBuild(
      (await new Poe2BuildStore({ userDataDir: root }).getCurrent())!
    )
    const values = (await read<Awaited<ReturnType<ReturnType<typeof supportValues>>>>(
      supportValues(1, false)
    ))!
    const support = values.supports.find(({ name }) => name === 'Rapid Attacks I')!
    const plan: Poe2BuildPlan = {
      ...UNCHANGED_PLAN,
      items: [{ slot: 'Ring 1', raw: RING }],
      supports: [{ group: 1, index: values.freeIndex!, gemId: support.gemId }]
    }
    // Asked right behind, so it comes in as soon as the plan lets go of the engine.
    const another = () =>
      service.borrow(async (one) => {
        await one.loadBuild(
          BUILD.replace('45% increased Physical', '400% increased Physical').replace(
            'level="60"',
            'level="20"'
          )
        )
      })
    const alone = await engine.gains(BUILD, phase, [plan])
    const [crossed] = await Promise.all([engine.gains(BUILD, phase, [plan]), another()])
    expect(alone?.gains).toHaveLength(1)
    expect(alone?.numbers).toHaveLength(2)
    expect(crossed).toEqual(alone)

    const write = async () => {
      const written = await engine.write(BUILD, BUILD, phase, plan)
      return 'reason' in written
        ? written
        : [written.xml, written.before.watched, written.after.watched]
    }
    const written = await write()
    expect(written).toHaveLength(3)
    const [again] = await Promise.all([write(), another()])
    expect(again).toEqual(written)
  }, 60_000)
  it('counts the quality of a gem wherever it reads the numbers of a plan', async () => {
    const build = await store.importText(HAMMER_WARRIOR, 'hammer.xml')
    const phase = defaultPhaseFromBuild(build)
    const plan: Poe2BuildPlan = { ...UNCHANGED_PLAN, gems: [{ group: 1, quality: 20 }] }
    const numbers = await engine.numbers(HAMMER_WARRIOR, phase, [plan])
    const written = await engine.write(HAMMER_WARRIOR, HAMMER_WARRIOR, phase, plan)
    if ('reason' in numbers || 'reason' in written) {
      throw new Error(JSON.stringify([numbers, written]))
    }
    const [before, after] = numbers.numbers
    expect(after!.damage! / before!.damage!).toBeGreaterThan(1.05)
    expect(differing(after!, written.after.watched.now)).toEqual([])
  }, 60_000)

  it('gives points back, for gold, only after the steps that use the points there are', async () => {
    const build = await store.importText(POISON_RANGER, 'poison.xml')
    const phase = defaultPhaseFromBuild(build)
    const node = (id: number) =>
      ({ id, name: String(id), kind: 'normal', attribute: null, mainSetOnly: false }) as const
    const stepOf = (changes: Partial<Poe2BuildPlan>) => ({
      changes: { ...UNCHANGED_PLAN, ...changes },
      nodesIn: changes.add?.map(node) ?? [],
      nodesOut: changes.remove?.map(node) ?? []
    })
    const moved = stepOf({ add: [11826], remove: [43923] })
    const spent = stepOf({
      add: [5802, 11825, 18049, 27500, 28050, 35901, 47374, 63888],
      attributes: [11825, 27500, 28050, 35901, 63888].map((id) => ({ id, attribute: 'Strength' }))
    })
    const plans = [
      moved.changes,
      { ...moved.changes, ...spent.changes, add: [...moved.changes.add, ...spent.changes.add] }
    ].map((plan) => ({ ...plan, remove: moved.changes.remove }))
    const measured = await engine.gains(POISON_RANGER, phase, plans)
    const found = [moved, spent].map((step, at): Poe2PlanStep => {
      const none = { gain: measured!.gains[at]!, worse: [], lacks: null }
      const rest = { pieces: [], runes: [], anoint: null, supports: [], nodesChanged: [] }
      return { ...step, ...none, ...rest, plan: plans[at]!, since: none }
    })
    const calculated = <T>(values: T) => ({ status: 'calculated', phaseKey: '', values }) as const
    const made = await makePlan(
      {
        ...engine,
        search: async () => calculated({ measured: 'main-skill' } as Poe2OptimizedBuild),
        split: async () => calculated(found)
      },
      { xml: POISON_RANGER, build },
      phase,
      { kind: 'plan', goal: 'both', anoint: false },
      { signal: new AbortController().signal, onStage: () => {}, ownFirst: true }
    )
    expect(made.steps.map(({ card }) => [card.points?.spent, card.points?.back])).toEqual([
      [8, 0],
      [1, 1]
    ])
  }, 120_000)
})
