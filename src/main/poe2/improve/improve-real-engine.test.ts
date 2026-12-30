import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ImproveState, ImproveStep } from '../../../shared/poe2/improve'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import {
  BOW_RANGER,
  HIGH_LICH,
  LOW_MERCENARY,
  SNIPER_WITCH,
  SPARK_WITCH,
  UNKNOWN_SKILL
} from '../engine/wish-builds.test-support'
import { PlanDesk } from '../plan/plan-desk'
import { planEngine } from '../plan/plan-engine'
import { supportGemReader } from '../swap/support-gems'
import { SwapDesk } from '../swap/swap-desk'
import { swapEngine } from '../swap/swap-engine'
import { ImproveDesk } from './improve-desk'
import { improveEngine } from './improve-engine'

const BROKEN = ['attribute', 'spirit', 'resistance', 'empty', 'charm', 'socket']
const stageOf = ({ kind }: ImproveStep): number =>
  BROKEN.includes(kind) ? 0 : kind === 'piece' ? 2 : 1

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('what to improve, with the real engine', () => {
  let root: string
  let store: Poe2BuildStore
  let service: PobEngineService
  let plans: PlanDesk
  let desk: ImproveDesk
  let news: ImproveState[] = []

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'poe2-improve-engine-'))
    store = new Poe2BuildStore({ userDataDir: root })
    const paths = getPobEngineResourcePaths()
    service = new PobEngineService({
      buildStore: store,
      resourcePaths: {
        ...paths,
        workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
    const readSupports = supportGemReader(paths.pobRoot)
    const swaps = new SwapDesk({
      store,
      engine: swapEngine(service),
      readSupports,
      readTree: (version) => service.getTreeData(version)
    })
    plans = new PlanDesk({
      store,
      swaps,
      engine: planEngine(service, async () => [...(await readSupports()).values()])
    })
    desk = new ImproveDesk({
      store,
      // The search goes on for as long as it is given: here it only has to answer.
      plans: {
        start: (request, more) => plans.start(request, { ...more, extraSeconds: 1 }),
        cancel: (id) => plans.cancel(id),
        get: (id) => plans.get(id),
        settled: () => plans.settled()
      },
      engine: improveEngine(service, async () => null),
      onChanged: (state) => news.push(state)
    })
  })
  afterAll(async () => {
    desk.close()
    plans.close()
    await service.close()
    await rm(root, { recursive: true, force: true })
  })

  it.each([
    ['attack with a weapon', BOW_RANGER, true],
    ['spell', SPARK_WITCH, true],
    ['minions', SNIPER_WITCH, true],
    ['damage over time', HIGH_LICH, true],
    ['low in the campaign', LOW_MERCENARY, true],
    ['a skill the engine does not know', UNKNOWN_SKILL, false]
  ])(
    '%s',
    async (_name, xml, knowsDamage) => {
      await store.importText(xml, 'invented.xml')
      // The build just brought in may still be telling of the one before.
      const started = await desk.start()
      news = [started]
      const state = await vi.waitFor(
        () => {
          const last = news.at(-1)
          if (!last || last.status === 'working') {
            throw new Error('still working')
          }
          return last
        },
        { timeout: 280_000, interval: 200 }
      )
      if (state.status !== 'ready') {
        throw new Error(JSON.stringify(state))
      }
      const { steps, about } = state
      expect(steps.length).toBeGreaterThan(0)
      expect(steps.length).toBeLessThanOrEqual(5)
      expect(steps.map(stageOf)).toEqual(steps.map(stageOf).toSorted())
      expect(about.unknownDamage === null).toBe(knowsDamage)
      const [first] = news
      expect(first).toMatchObject({ status: 'working', stage: 'broken' })
      for (const step of steps) {
        if (step.kind === 'plan') {
          const { before, after, lacks } = step.card
          const isShort = steps.some(({ kind }) => kind === 'attribute' || kind === 'spirit')
          expect(isShort || Object.keys(lacks).length === 0).toBe(true)
          for (const element of ['fire', 'cold', 'lightning'] as const) {
            expect(after[element]).toBeGreaterThanOrEqual(Math.min(before[element] ?? 0, 75))
          }
        }
        if (step.kind === 'piece') {
          expect(step.buy.wishes.length).toBeGreaterThan(0)
          expect(knowsDamage || !step.buy.slot.startsWith('Weapon 1')).toBe(true)
        }
      }
    },
    300_000
  )
})
