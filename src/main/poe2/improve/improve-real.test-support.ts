import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { vi } from 'vitest'
import type { ImproveState } from '../../../shared/poe2/improve'
import { Poe2BuildStore } from '../build/build-store'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { PlanDesk } from '../plan/plan-desk'
import { planEngine } from '../plan/plan-engine'
import { supportGemReader } from '../swap/support-gems'
import { SwapDesk } from '../swap/swap-desk'
import { swapEngine } from '../swap/swap-engine'
import { ImproveDesk } from './improve-desk'
import { improveEngine, type PersonToImprove } from './improve-engine'

export type RealImprove = {
  readonly plans: PlanDesk
  /** Everything told of one build, the last one with the whole answer. */
  readonly improve: (
    xml: string,
    who?: PersonToImprove
  ) => Promise<{
    readonly news: readonly ImproveState[]
    readonly state: ImproveState & { status: 'ready' }
  }>
  readonly close: () => Promise<void>
}

/** "O que eu melhoro?" as the app puts it together, with the real engine and files of its own. */
export async function openRealImprove(): Promise<RealImprove> {
  const root = await mkdtemp(path.join(tmpdir(), 'poe2-improve-engine-'))
  const store = new Poe2BuildStore({ userDataDir: root })
  const paths = getPobEngineResourcePaths()
  const service = new PobEngineService({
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
  const plans = new PlanDesk({
    store,
    swaps,
    engine: planEngine(service, async () => [...(await readSupports()).values()])
  })
  let news: ImproveState[] = []
  let person: PersonToImprove | null = null
  const desk = new ImproveDesk({
    store,
    // The search goes on for as long as it is given: here it only has to answer.
    plans: {
      start: (request, more) => plans.start(request, { ...more, extraSeconds: 1 }),
      cancel: (id) => plans.cancel(id),
      get: (id) => plans.get(id),
      settled: () => plans.settled()
    },
    engine: improveEngine(service, async () => person),
    onChanged: (state) => news.push(state)
  })
  return {
    plans,
    improve: async (xml, who) => {
      person = who ?? null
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
      return { news, state }
    },
    close: async () => {
      desk.close()
      plans.close()
      await service.close()
      await rm(root, { recursive: true, force: true })
    }
  }
}
