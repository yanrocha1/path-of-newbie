import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Poe2EngineRequest } from '../../../shared/poe2/engine'
import { PobEngineController, type PobEngineControllerOptions } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import type { PobEngineProcess, PobEngineSpawnConfig } from './pob-engine-process'
import { itemModValues } from './pob-engine-readings'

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
Full Quiver
Broadhead Quiver
Implicits: 0
Adds 10 to 20 Lightning Damage to Attacks</Item><ItemSet id="1"><Slot name="Weapon 1" itemId="1"/><Slot name="Weapon 2" itemId="2"/></ItemSet></Items>
  <Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

const MEMORY = {
  workingSetMB: 100,
  peakWorkingSetMB: null,
  privateMB: null,
  nodeHeapUsedMB: null,
  luaMemKB: null
}

/** Answers everything at once and grows with each build, but takes a moment to go away, as a real process does. */
class SlowToLeaveProcess implements PobEngineProcess {
  readonly pid = 1
  readonly asked: string[] = []
  alive = true
  private workingSetMB = MEMORY.workingSetMB
  private readonly onMessage: ((message: unknown) => void)[] = []
  private readonly onExit: ((code: number) => void)[] = []
  private leaving: Promise<number> | null = null

  constructor() {
    setTimeout(() => this.tell({ id: 0, ok: true, mem: MEMORY }), 0)
  }

  on(event: 'message' | 'exit', listener: (value: never) => void): void {
    const listeners: unknown[] = event === 'message' ? this.onMessage : this.onExit
    listeners.push(listener)
  }

  postMessage(message: Poe2EngineRequest): void {
    this.asked.push(message.op)
    if (message.op !== 'shutdown') {
      this.workingSetMB += message.op === 'load' ? 10 : 0
      const mem = { ...MEMORY, workingSetMB: this.workingSetMB }
      setTimeout(() => this.tell({ id: message.id, ok: true, ms: 1, mem, data: {} }), 0)
    }
  }

  terminate(): Promise<number> {
    this.leaving ??= new Promise((resolve) => {
      setTimeout(() => {
        this.alive = false
        this.onExit.forEach((listener) => listener(0))
        resolve(0)
      }, 50)
    })
    return this.leaving
  }

  private tell(message: unknown): void {
    if (this.alive) {
      this.onMessage.forEach((listener) => listener(message))
    }
  }
}

describe('closing the PoB engine', () => {
  it('leaves no process behind when it closes in the middle of a preventive restart', async () => {
    const processes: SlowToLeaveProcess[] = []
    const controller = new PobEngineController({
      spawnConfig: { workerEntryPath: '', pobRoot: '', harnessPath: '', isolatedDir: '' },
      spawnProcess: () => {
        const started = new SlowToLeaveProcess()
        processes.push(started)
        return started
      },
      maxWorkingSetMB: 1,
      maxGrownMB: 0,
      idleTimeoutMs: 0
    })
    await controller.loadBuild(BUILD)
    const reload = controller.loadBuild(BUILD).then(
      () => 'loaded',
      (error: { code?: string }) => error.code
    )
    await expect.poll(() => controller.getStatus().running, { interval: 1 }).toBe(false)
    expect(processes[0]?.alive).toBe(true)

    await controller.close()
    expect(processes.map((one) => one.alive)).toEqual([false])
    expect(await reload).toBe('ENGINE_CLOSED')
    expect(processes).toHaveLength(1)
  })
})

it('goes on past the limit while kept open, and another process has the build after renewing', async () => {
  const processes: SlowToLeaveProcess[] = []
  const controller = new PobEngineController({
    spawnConfig: { workerEntryPath: '', pobRoot: '', harnessPath: '', isolatedDir: '' },
    spawnProcess: () => {
      const started = new SlowToLeaveProcess()
      processes.push(started)
      return started
    },
    maxGrownMB: 10,
    idleTimeoutMs: 0
  })
  const load = (): Promise<unknown> => controller.keepOpen(() => controller.loadBuild(BUILD))
  await load()
  await load()
  expect(controller.isDue()).toBe(true)
  await load()
  expect(processes).toHaveLength(1)
  await controller.renew()
  expect(controller.isDue()).toBe(false)
  expect(processes.map(({ asked: ops }) => ops.at(-1))).toEqual(['shutdown', 'load'])
  // Nothing to renew, and nothing happens.
  await controller.renew()
  expect(processes).toHaveLength(2)
  await controller.close()
})

describe('an engine nobody uses', () => {
  const GB = 1024 ** 3
  const MINUTE = 60_000
  let free = 0
  let controller: PobEngineController
  let game: () => Promise<boolean | null>
  let isAwaited: boolean
  const isOpen = (): boolean => controller.getStatus().running
  const uses = async (): Promise<void> => {
    const used = controller.loadBuild(BUILD)
    await vi.advanceTimersByTimeAsync(100)
    await used
  }

  beforeEach(async () => {
    vi.useFakeTimers()
    controller = new PobEngineController({
      spawnConfig: { workerEntryPath: '', pobRoot: '', harnessPath: '', isolatedDir: '' },
      spawnProcess: () => new SlowToLeaveProcess(),
      getFreeMemoryBytes: () => free,
      isGameOpen: () => game(),
      isAwaitedInGame: () => isAwaited
    })
    free = 8 * GB
    isAwaited = true
    game = async () => true
    await uses()
  })
  afterEach(async () => {
    const closed = controller.close()
    await vi.advanceTimersByTimeAsync(100)
    await closed
    vi.useRealTimers()
  })

  const goesAfter = async (minutes: number): Promise<void> => {
    await vi.advanceTimersByTimeAsync((minutes - 0.1) * MINUTE)
    expect(isOpen()).toBe(true)
    await vi.advanceTimersByTimeAsync(0.2 * MINUTE)
    expect(isOpen()).toBe(false)
    expect(controller.getStatus().idleShutdownCount).toBe(1)
  }

  it.each([
    [1.4, true, 1],
    [1.4, false, 1],
    [1.5, false, 5],
    [2.5, false, 5],
    [3, false, 5],
    [3, null, 5],
    [8, false, 5]
  ] as const)('with %s GB free and the game open: %s, goes after %s min', async (gb, open, min) => {
    free = gb * GB
    game = async () => open
    await goesAfter(min)
  })

  it('stays the whole game with memory left, and goes within a minute of the game closing', async () => {
    await vi.advanceTimersByTimeAsync(180 * MINUTE)
    free = 3 * GB
    await vi.advanceTimersByTimeAsync(10 * MINUTE)
    expect(isOpen()).toBe(true)
    game = async () => false
    await vi.advanceTimersByTimeAsync(MINUTE)
    expect(isOpen()).toBe(false)
  })

  it('goes in the middle of the game when no copied item is waited for', async () => {
    isAwaited = false
    await goesAfter(5)
  })

  it.each([
    ['open', async () => true],
    ['not known', async () => null],
    [
      'not read',
      async () => {
        throw new Error('refused')
      }
    ]
  ] as const)('stays with 1.5 to 3 GB and the game %s, unable to come back', async (_, answer) => {
    game = answer
    free = 1.5 * GB
    await vi.advanceTimersByTimeAsync(10 * MINUTE)
    free = 2.9 * GB
    await vi.advanceTimersByTimeAsync(10 * MINUTE)
    expect(isOpen()).toBe(true)
  })

  it('goes within a minute of the memory falling, while it waits and after', async () => {
    free = 2 * GB
    await vi.advanceTimersByTimeAsync(2.5 * MINUTE)
    free = 1.4 * GB
    await vi.advanceTimersByTimeAsync(0.4 * MINUTE)
    // It rose again before anyone looked.
    free = 2 * GB
    await vi.advanceTimersByTimeAsync(9.6 * MINUTE)
    expect(isOpen()).toBe(true)
    free = 1.4 * GB
    await vi.advanceTimersByTimeAsync(0.6 * MINUTE)
    expect(isOpen()).toBe(false)
  })

  it('goes within a minute of the memory coming back, not knowing of the game, or of it closing', async () => {
    game = async () => null
    free = 2 * GB
    await vi.advanceTimersByTimeAsync(8.5 * MINUTE)
    expect(isOpen()).toBe(true)
    free = 3 * GB
    await vi.advanceTimersByTimeAsync(0.6 * MINUTE)
    expect(isOpen()).toBe(false)
    game = async () => true
    await uses()
    free = 2 * GB
    await vi.advanceTimersByTimeAsync(8.5 * MINUTE)
    expect(isOpen()).toBe(true)
    game = async () => false
    await vi.advanceTimersByTimeAsync(0.6 * MINUTE)
    expect(isOpen()).toBe(false)
  })

  it('looks for the game only after the five minutes, once a minute at most', async () => {
    const looks = vi.fn(async () => true)
    game = looks
    free = 2 * GB
    await vi.advanceTimersByTimeAsync(4.9 * MINUTE)
    expect(looks).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3 * MINUTE)
    expect(looks).toHaveBeenCalledTimes(3)
  })

  it('stays when it was used while the game was being looked for', async () => {
    let tell = (_open: boolean): void => {}
    game = () => new Promise((done) => (tell = done))
    free = 2 * GB
    await vi.advanceTimersByTimeAsync(5.1 * MINUTE)
    await uses()
    tell(false)
    await vi.advanceTimersByTimeAsync(4 * MINUTE)
    expect(isOpen()).toBe(true)
  })

  it('counts from the last time it was used, and comes back when asked', async () => {
    game = async () => false
    await vi.advanceTimersByTimeAsync(4 * MINUTE)
    await uses()
    await vi.advanceTimersByTimeAsync(4 * MINUTE)
    expect(isOpen()).toBe(true)
    await vi.advanceTimersByTimeAsync(1.1 * MINUTE)
    expect(isOpen()).toBe(false)
    await uses()
    expect(isOpen()).toBe(true)
  })
})

async function withController(
  limits: Partial<PobEngineControllerOptions>,
  run: (controller: PobEngineController) => Promise<void>
): Promise<void> {
  const isolatedDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-restart-'))
  const { pobRoot, harnessPath } = getPobEngineResourcePaths()
  const spawnConfig: PobEngineSpawnConfig = {
    pobRoot,
    harnessPath,
    isolatedDir,
    workerEntryPath: path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
  }
  const controller = new PobEngineController({ spawnConfig, idleTimeoutMs: 0, ...limits })
  try {
    await run(controller)
  } finally {
    await controller.close()
    await rm(isolatedDir, { recursive: true, force: true })
  }
}

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('restarting a PoB engine that grew too big', () => {
  it('keeps the memory cap while measuring, with the build, stage and open swaps intact', async () => {
    const walk = async (controller: PobEngineController): Promise<unknown[]> => {
      await controller.loadBuild(BUILD)
      await controller.selectPhase({ spec: 1, itemSet: 1, skillSet: 1, configSet: 1, level: 40 })
      await controller.selectPhase({ level: 33 })
      await controller.swapNode({ nodeId: 3492, action: 'dealloc' })
      await controller.swapItem({ slot: 'Weapon 2', itemId: 0 })
      await controller.swapItem({ slot: 'Weapon 1', itemId: 0 })
      await controller.undo()
      const values = await controller.read(itemModValues('Weapon 1'))
      // A mod that exists as prefix and as suffix is called one or the other, by chance, in each process.
      const mods = values?.mods.map(({ affix: _affix, ...mod }) => mod)
      const after = [await controller.recalc(), await controller.undo(), await controller.undo()]
      return [
        { ...values, mods },
        ...after.map(({ data }) => ({ stats: data.stats, undoDepth: data.undoDepth }))
      ]
    }
    await withController({ maxWorkingSetMB: 100_000 }, async (roomy) => {
      const expected = await walk(roomy)
      expect(roomy.getStatus().restartCount).toBe(0)
      expect(expected).toMatchObject([
        { category: 'weapon.bow' },
        { undoDepth: 2, stats: { phase: { level: 33 } } },
        { undoDepth: 1 },
        { undoDepth: 0 }
      ])
      await withController({ maxWorkingSetMB: 1, maxGrownMB: -500 }, async (tight) => {
        expect(await walk(tight)).toEqual(expected)
        expect(tight.getStatus().restartCount).toBeGreaterThan(0)
      })
    })
  }, 120_000)

  it('has the build put aside back as it was, and says so when it went with its process', async () => {
    const dressed = async (controller: PobEngineController): Promise<void> => {
      await controller.loadBuild(BUILD, { cleanAfter: false })
      await controller.selectPhase({ spec: 1, itemSet: 1, skillSet: 1, configSet: 1, level: 33 })
      await controller.swapItem({ slot: 'Weapon 2', itemId: 0 })
    }
    const other = async (controller: PobEngineController): Promise<void> => {
      await controller.loadBuild(BUILD.replace('level="60"', 'level="12"'), { cleanAfter: false })
      await controller.swapNode({ nodeId: 3492, action: 'dealloc' })
      await controller.swapItem({ slot: 'Weapon 1', itemId: 0 })
    }
    const numbers = async (controller: PobEngineController): Promise<unknown> => {
      const { stats, undoDepth } = (await controller.recalc()).data
      const { stats: undone } = (await controller.undo()).data
      return { stats, undoDepth, undone }
    }
    await withController({ maxWorkingSetMB: 100_000 }, async (roomy) => {
      await dressed(roomy)
      const expected = await numbers(roomy)
      expect(expected).toMatchObject({ undoDepth: 1, stats: { phase: { level: 33 } } })
      await dressed(roomy)
      for (let times = 0; times < 2; times += 1) {
        await roomy.clean()
        await roomy.putAside()
        await other(roomy)
        expect(await roomy.takeBack()).toBe(true)
      }
      expect(await roomy.takeBack()).toBe(false)
      expect(await numbers(roomy)).toEqual(expected)
    })
    await withController({ maxWorkingSetMB: 1, maxGrownMB: -500 }, async (short) => {
      await dressed(short)
      await short.putAside()
      await other(short)
      expect(await short.takeBack()).toBe(false)
    })
  }, 120_000)
})
