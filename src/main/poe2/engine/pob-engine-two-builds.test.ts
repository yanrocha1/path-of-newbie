import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Poe2PhaseCalculationResult, Poe2PhaseReading } from '../../../shared/poe2/engine'
import { Poe2BuildStore } from '../build/build-store'
import { PobEngineController } from './pob-engine-controller'
import type { DressedBuild } from './pob-engine-loan'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import { PobEngineService } from './pob-engine-service'

/** Two stages in the same file, so a stage of one build is there in the other too. */
const buildOf = (level: number, spec: 1 | 2): string => `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="${level}" targetVersion="0_1" className="Ranger" mainSocketGroup="1"/>
  <Tree activeSpec="${spec}"><Spec title="A" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828"/><Spec title="B" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1" includeInFullDPS="true"><Gem nameSpec="Lightning Arrow" gemId="Metadata/Items/Gems/SkillGemLightningArrow" skillId="LightningArrowPlayer" variantId="LightningArrow" level="12" quality="0" count="1" enabled="true" enableGlobal1="true" enableGlobal2="true"/></Skill></SkillSet></Skills>
  <Items activeItemSet="1"><ItemSet id="1"/></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

const EARLIER = buildOf(45, 1)
const LATER = buildOf(60, 2)
const OWN_STAGE = '2:1:1:1:1:60:1'

const ofLevel = (level: number) => ({ spec: 1, itemSet: 1, skillSet: 1, configSet: 1, level })

const phaseLevel = (result: Poe2PhaseCalculationResult): number | null =>
  result.status === 'calculated' ? result.stats.phase.level : null

const stageOf = (read: Poe2PhaseReading<unknown>): string =>
  read.status === 'calculated' ? read.phaseKey : read.reason

/** Keeps the engine with the next stage asked of it until `arrival` is over. A disk slower than the
 *  engine would bring the later build only after everything was answered, rightly, for the earlier. */
function busyUntil(arrival: Promise<unknown>): Promise<void> {
  const real = PobEngineController.prototype.selectPhase
  return new Promise((begun) => {
    vi.spyOn(PobEngineController.prototype, 'selectPhase').mockImplementationOnce(async function (
      this: PobEngineController,
      ...asked
    ) {
      const answer = await real.apply(this, asked)
      begun()
      await arrival
      return answer
    })
  })
}

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('two builds that arrive almost together', () => {
  let userDataDir: string
  let store: Poe2BuildStore
  let service: PobEngineService
  let shown: Poe2PhaseCalculationResult[]

  beforeEach(async () => {
    userDataDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-two-'))
    store = new Poe2BuildStore({ userDataDir })
    shown = []
    service = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...getPobEngineResourcePaths(),
        workerEntryPath: path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 },
      onChanged: (result) => shown.push(result)
    })
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    await service.close()
    await rm(userDataDir, { recursive: true, force: true })
  })

  it('reads the later one in its own stage, never in the one of the earlier', async () => {
    const arrived = Promise.withResolvers<void>()
    const busy = busyUntil(arrived.promise)
    await store.importText(buildOf(30, 1), 'first.xml')
    await busy
    // Both arrive while the engine is still busy with the first.
    await store.importText(EARLIER, 'earlier.xml')
    const between = service.readings.checkUp()
    const plan = service.plans.checkUp()
    await store.importText(LATER, 'later.xml')
    arrived.resolve()
    expect(stageOf(await between)).toBe(OWN_STAGE)
    expect(stageOf(await plan)).toBe(OWN_STAGE)
    expect(await service.getCalculated()).toMatchObject({
      status: 'calculated',
      phaseKey: OWN_STAGE,
      stats: { phase: { level: 60, activeSpec: 2 } }
    })
  }, 60_000)

  it('drops a stage chosen in the build that was there before', async () => {
    await store.importText(EARLIER, 'earlier.xml')
    const chosen = { spec: 2, itemSet: 1, skillSet: 1, configSet: 1, level: 45 }
    expect(await service.selectPhase(chosen)).toMatchObject({ phaseKey: '2:1::1:1:45:' })
    const arrived = Promise.withResolvers<void>()
    const busy = busyUntil(arrived.promise)
    const late = service.selectPhase({ ...chosen, spec: 1 })
    const waiting = service.selectPhase(chosen)
    await busy
    await store.importText(LATER, 'later.xml')
    const read = service.readings.checkUp()
    arrived.resolve()
    // Begun before the later one arrived: still of the earlier, and it says so.
    expect(await late).toMatchObject({ phaseKey: '1:1::1:1:45:', stats: { phase: { level: 45 } } })
    expect(await waiting).toMatchObject({
      phaseKey: OWN_STAGE,
      stats: { phase: { level: 60, activeSpec: 2 } }
    })
    expect(stageOf(await read)).toBe(OWN_STAGE)
  }, 60_000)

  it('never shows the numbers of the earlier one over the later', async () => {
    await store.importText(EARLIER, 'earlier.xml')
    await service.getCalculated()
    const arrived = Promise.withResolvers<void>()
    const busy = busyUntil(arrived.promise)
    const late = service.selectPhase({ ...ofLevel(45), spec: 2 })
    await busy
    await store.importText(LATER, 'later.xml')
    shown = []
    arrived.resolve()
    expect(await late).toMatchObject({ stats: { phase: { level: 45 } } })
    expect(await service.getCalculated()).toMatchObject({ phaseKey: OWN_STAGE })
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.filter((result) => phaseLevel(result) !== 60)).toEqual([])
  }, 60_000)

  it('shows nothing of the earlier one that was being written when the later arrived', async () => {
    const [begun, arrived] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
    vi.spyOn(service, 'getTreeData').mockImplementationOnce(async () => {
      begun.resolve()
      await arrived.promise
      return null
    })
    await store.importText(EARLIER, 'earlier.xml')
    await begun.promise
    await store.importText(LATER, 'later.xml')
    shown = []
    arrived.resolve()
    expect(await service.getCalculated()).toMatchObject({ phaseKey: OWN_STAGE })
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.filter((result) => phaseLevel(result) !== 60)).toEqual([])
  }, 60_000)

  it('reads the stage on the screen after another one failed half way', async () => {
    await store.importText(LATER, 'later.xml')
    await service.getCalculated()
    const real = PobEngineController.prototype.selectPhase
    vi.spyOn(PobEngineController.prototype, 'selectPhase').mockImplementationOnce(async function (
      this: PobEngineController,
      ...asked
    ) {
      await real.apply(this, asked)
      throw new Error('stopped half way')
    })
    expect(await service.selectPhase({ ...ofLevel(20), spec: 1 })).toMatchObject({
      reason: 'engine-error'
    })
    const selected = vi.spyOn(PobEngineController.prototype, 'selectPhase')
    expect(stageOf(await service.readings.checkUp())).toBe(OWN_STAGE)
    expect(selected.mock.lastCall?.[0].level).toBe(60)
  }, 60_000)

  it('answers at once for a build that was already read, without the engine', async () => {
    await store.importText(EARLIER, 'earlier.xml')
    const first = await service.getCalculated()
    const read = await service.readings.checkUp()
    await store.importText(LATER, 'later.xml')
    expect(await service.getCalculated()).toMatchObject({ phaseKey: OWN_STAGE })
    const asked = [
      vi.spyOn(PobEngineController.prototype, 'loadBuild'),
      vi.spyOn(PobEngineController.prototype, 'selectPhase'),
      vi.spyOn(PobEngineController.prototype, 'read')
    ]
    await store.importText(EARLIER, 'earlier.xml')
    expect(await service.getCalculated()).toEqual({ ...first, fromCache: true })
    expect(await service.readings.checkUp()).toEqual(read)
    expect(asked.map(({ mock }) => mock.calls.length)).toEqual([0, 0, 0])
  }, 60_000)

  it('gives its place to another process while nobody copies, and the next item finds the same', async () => {
    await service.close()
    const pids: (number | null | undefined)[] = []
    const newService = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...getPobEngineResourcePaths(),
        workerEntryPath: path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0, maxGrownMB: -500 }
    })
    service = newService
    await store.importText(LATER, 'later.xml')
    const me: DressedBuild<number> = {
      key: 'me',
      base: 'build',
      phase: {},
      open: (engine, xml) => engine.loadBuild(xml),
      dress: async () => 1
    }
    const used: PobEngineController[] = []
    const copy = (): Promise<unknown> =>
      newService.borrowAs(me, new AbortController().signal, async (engine) => {
        used.push(engine)
        pids.push(engine.getStatus().pid)
        return (await engine.recalc()).data.stats
      })
    const first = await copy()
    // Copied right after, it is still the same process.
    expect(await copy()).toEqual(first)
    await expect.poll(() => used[0]?.getStatus().pid, { timeout: 20_000 }).not.toBe(pids[0])
    expect(await copy()).toEqual(first)
    expect(first).toMatchObject({ phase: { level: 60 } })
    expect(pids[1]).toBe(pids[0])
    expect(pids[2]).not.toBe(pids[0])
  }, 60_000)
})
