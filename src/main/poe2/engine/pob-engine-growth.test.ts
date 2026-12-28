import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { Poe2EngineRequest } from '../../../shared/poe2/engine'
import { PobEngineController } from './pob-engine-controller'
import { getPobEngineResourcePaths } from './pob-engine-paths'
import type { PobEngineProcess } from './pob-engine-process'

const BUILD = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="60" targetVersion="0_1" className="Ranger" mainSocketGroup="1" viewMode="TREE"/>
  <Tree activeSpec="1"><Spec title="R" treeVersion="1_0" classId="2" ascendClassId="1" nodes="50459,13828"/></Tree>
  <Skills activeSkillSet="1"><SkillSet id="1"/></Skills>
  <Items activeItemSet="1"><ItemSet id="1"/></Items>
</PathOfBuilding2>`

/** Answers with the memory it is told to have, and takes a moment to go away. */
class PretendProcess implements PobEngineProcess {
  readonly pid = 1
  isAlive = true
  private readonly onMessage: ((message: unknown) => void)[] = []
  private readonly onExit: ((code: number) => void)[] = []
  private leaving: Promise<number> | null = null

  constructor(
    private readonly pc: { workingSetMB: number; answer: (op: string) => object | null }
  ) {
    this.tell({ id: 0, ok: true })
  }

  on(event: 'message' | 'exit', listener: (value: never) => void): void {
    const listeners: unknown[] = event === 'message' ? this.onMessage : this.onExit
    listeners.push(listener)
  }

  postMessage({ id, op }: Poe2EngineRequest): void {
    const answer = op === 'shutdown' ? null : this.pc.answer(op)
    if (answer) {
      this.tell({ id, ok: true, ms: 1, data: {}, ...answer })
    }
  }

  terminate(): Promise<number> {
    this.leaving ??= new Promise((resolve) =>
      setTimeout(() => {
        this.isAlive = false
        this.onExit.forEach((listener) => listener(0))
        resolve(0)
      }, 40)
    )
    return this.leaving
  }

  private tell(message: object): void {
    const mem = { workingSetMB: this.pc.workingSetMB }
    setTimeout(() => this.isAlive && this.onMessage.forEach((tell) => tell({ mem, ...message })), 0)
  }
}

function pretendPc() {
  const pc = { workingSetMB: 0, answer: (_op: string): object | null => ({}) }
  const processes: PretendProcess[] = []
  const most = { alive: 0 }
  const controller = new PobEngineController({
    spawnConfig: { workerEntryPath: '', pobRoot: '', harnessPath: '', isolatedDir: '' },
    spawnProcess: () => {
      const opened = new PretendProcess(pc)
      processes.push(opened)
      most.alive = Math.max(most.alive, processes.filter(({ isAlive }) => isAlive).length)
      return opened
    },
    idleTimeoutMs: 0
  })
  return { pc, processes, most, controller }
}

const asks = (controller: PobEngineController): Promise<unknown> =>
  controller.read((send) => send({ op: 'checkUp' }))

it('keeps one process for a build that is big by itself, however many times it is read', async () => {
  const { pc, processes, controller } = pretendPc()
  // Measured with a guide of ten stages: 540 MB with it open, and 600 for as long as it is used.
  pc.workingSetMB = 540
  await controller.loadBuild(BUILD)
  pc.workingSetMB = 600
  for (let times = 0; times < 60; times += 1) {
    await controller.loadBuild(BUILD)
    await asks(controller)
  }
  expect(controller.isDue()).toBe(false)
  // Another process would be as big, and would only be opened again and again.
  pc.workingSetMB = 1_000
  await controller.leave()
  await controller.loadBuild(BUILD)
  await asks(controller)
  await controller.loadBuild(BUILD)
  expect(processes).toHaveLength(2)
  await controller.close()
})

it('gives its place to another once it grew: when nobody waits, or at once near the limit', async () => {
  const { pc, processes, controller } = pretendPc()
  pc.workingSetMB = 400
  await controller.loadBuild(BUILD)
  pc.workingSetMB = 700
  await asks(controller)
  await controller.loadBuild(BUILD)
  expect(processes).toHaveLength(1)
  expect(controller.isDue()).toBe(true)
  pc.workingSetMB = 400
  await controller.renew()
  expect(controller.isDue()).toBe(false)
  expect(processes).toHaveLength(2)

  pc.workingSetMB = 950
  await asks(controller)
  pc.workingSetMB = 400
  await asks(controller)
  expect(processes).toHaveLength(3)
  await controller.close()
  expect(processes.some(({ isAlive }) => isAlive)).toBe(false)
})

it('gives back the memory of one that reached the limit, and answers the next in another', async () => {
  const { pc, processes, controller } = pretendPc()
  await controller.loadBuild(BUILD)
  pc.answer = () => ({ ok: false, error: 'not enough memory' })
  await expect(asks(controller)).rejects.toMatchObject({ code: 'ENGINE_ERROR' })
  expect(controller.getStatus().running).toBe(false)
  pc.answer = () => ({})
  await controller.loadBuild(BUILD)
  expect(processes).toHaveLength(2)
  await controller.close()
})

it('does not try again and again a build that does not fit, and takes the next one', async () => {
  const { pc, processes, controller } = pretendPc()
  const large = BUILD.replace('level="60"', 'level="61"')
  await controller.loadBuild(BUILD)
  pc.answer = (op) => (op === 'load' ? { ok: false, error: 'not enough memory' } : {})
  // Once where another was open, and once alone.
  await expect(controller.loadBuild(large)).rejects.toThrow('not enough memory')
  expect(processes).toHaveLength(2)
  await expect(controller.loadBuild(large)).rejects.toThrow('not enough memory')
  expect(processes).toHaveLength(2)
  pc.answer = () => ({})
  await controller.loadBuild(BUILD)
  await controller.loadBuild(large)
  expect(processes).toHaveLength(3)
  await controller.close()
})

it('does not keep for a small build what a much larger one took', async () => {
  const { pc, processes, controller } = pretendPc()
  pc.workingSetMB = 1_100
  await controller.loadBuild(BUILD.replace('title="R"', `title="${'R'.repeat(4_000)}"`))
  expect(controller.isDue()).toBe(false)
  await controller.loadBuild(BUILD)
  expect(controller.isDue()).toBe(true)
  pc.workingSetMB = 400
  await controller.renew()
  expect(controller.isDue()).toBe(false)
  expect(processes).toHaveLength(2)
  await controller.close()
})

it('never has two processes open, not even after an answer that never comes', async () => {
  const { pc, processes, most, controller } = pretendPc()
  await controller.loadBuild(BUILD)
  pc.answer = (op) => (op === 'recalc' ? null : {})
  await expect(controller.recalc({ timeoutMs: 5 })).rejects.toMatchObject({ code: 'TIMEOUT' })
  await controller.loadBuild(BUILD)
  expect(processes).toHaveLength(2)
  expect(most.alive).toBe(1)

  // Closed right after one: it is waited for too.
  await expect(controller.recalc({ timeoutMs: 5 })).rejects.toMatchObject({ code: 'TIMEOUT' })
  await controller.close()
  expect(processes.some(({ isAlive }) => isAlive)).toBe(false)
})

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
it.runIf(process.platform === 'win32')(
  'goes on in another process when Windows refuses it more memory',
  async () => {
    const isolatedDir = await mkdtemp(path.join(tmpdir(), 'poe2-engine-growth-'))
    const { pobRoot, harnessPath } = getPobEngineResourcePaths()
    const workerEntryPath = path.resolve(import.meta.dirname, 'pob-engine-worker-entry.ts')
    const open = (mostMemoryMB?: number): PobEngineController =>
      new PobEngineController({
        spawnConfig: { pobRoot, harnessPath, isolatedDir, workerEntryPath, mostMemoryMB },
        idleTimeoutMs: 0
      })
    let controller = open()
    try {
      // What one build takes differs by some 30 MB from one process to the next, so the limit follows it.
      await controller.loadBuild(BUILD, { cleanAfter: false })
      const taken = controller.getStatus().lastMemory?.privateMB ?? 0
      expect(taken).toBeGreaterThan(0)

      // Lua gives some of it back now and then. When it never got to the limit, a lower one is tried.
      let pids = new Set<number | null>()
      for (const more of [60, 45, 30]) {
        await controller.close()
        controller = open(Math.ceil(taken) + more)
        pids = new Set()
        for (let level = 1; level <= 33 && pids.size < 2; level += 1) {
          const text = BUILD.replace('level="60"', `level="${level}"`)
          // Refused outside of Lua, it ends the process itself: then the next one goes on.
          const loaded = await controller
            .loadBuild(text, { cleanAfter: false })
            .catch((error: { code?: string }) => {
              if (error.code !== 'WORKER_CRASHED') {
                throw error
              }
            })
          if (loaded) {
            expect(loaded.data.stats.phase.level).toBe(level)
            pids.add(controller.getStatus().pid)
          }
        }
        if (pids.size === 2) {
          break
        }
      }
      expect(pids.size).toBe(2)
    } finally {
      await controller.close()
      await rm(isolatedDir, { recursive: true, force: true })
    }
  },
  120_000
)
