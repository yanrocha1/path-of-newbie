import { app, BrowserWindow, ipcMain } from 'electron'
import {
  planRequest,
  planStepNumber,
  POE2_PLAN_CHANNELS,
  type PlanDecision,
  type PlanNews,
  type PlanState
} from '../../../shared/poe2/plan'
import { isSwapId } from '../../../shared/poe2/swap'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Poe2BuildStore } from '../build/build-store'
import type { PobEngineService } from '../engine/pob-engine-service'
import type { SwapDesk } from '../swap/swap-desk'
import type { SupportGems } from '../swap/support-gems'
import { PlanDesk } from './plan-desk'
import { planEngine } from './plan-engine'
import { tellPlansFrom } from './plan-ahead'

function broadcast(news: PlanNews): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (
      !window.isDestroyed() &&
      !window.webContents.isDestroyed() &&
      isOrcaAppWindowRenderer(window.webContents)
    ) {
      window.webContents.send(POE2_PLAN_CHANNELS.changed, news)
    }
  }
}

/** Registers the plan of small steps. The window names a plan and the step on its screen; never a
 *  change, a number or a text: the engine finds them all. */
export function registerPoe2PlanHandlers(
  store: Poe2BuildStore,
  service: Pick<PobEngineService, 'borrowShown' | 'plans' | 'getTreeData'>,
  swaps: SwapDesk,
  readSupports: () => Promise<SupportGems>
): PlanDesk {
  const engine = planEngine(service, async () => [...(await readSupports()).values()])
  const desk = new PlanDesk({ store, swaps, engine, onChanged: broadcast })
  tellPlansFrom(desk)
  app.once('will-quit', () => desk.close())

  const handle = <T>(
    channel: string,
    read: (...raw: readonly unknown[]) => T | null,
    run: (input: T) => Promise<PlanState | PlanDecision>
  ): void => {
    ipcMain.handle(channel, (event, ...raw: unknown[]): Promise<PlanState | PlanDecision> => {
      if (!isOrcaAppWindowRenderer(event.sender)) {
        throw new Error('Unauthorized renderer for PoE 2 plan IPC')
      }
      const input = read(...raw)
      if (input === null) {
        throw new Error('Invalid PoE 2 plan request')
      }
      return run(input)
    })
  }
  const planId = (raw: unknown, ...rest: readonly unknown[]): string | null =>
    isSwapId(raw) && rest.length === 0 ? raw : null
  const stepOf = (
    raw: unknown,
    step: unknown,
    ...rest: readonly unknown[]
  ): { id: string; step: number } | null => {
    const number = planStepNumber(step)
    return isSwapId(raw) && number !== null && rest.length === 0 ? { id: raw, step: number } : null
  }

  handle(
    POE2_PLAN_CHANNELS.start,
    (raw, ...rest) => (rest.length === 0 ? planRequest(raw) : null),
    (request) => desk.start(request)
  )
  handle(POE2_PLAN_CHANNELS.cancel, planId, (id) => desk.cancel(id))
  handle(POE2_PLAN_CHANNELS.get, planId, (id) => desk.get(id))
  handle(POE2_PLAN_CHANNELS.accept, stepOf, ({ id, step }) => desk.accept(id, step))
  handle(POE2_PLAN_CHANNELS.undo, stepOf, ({ id, step }) => desk.undo(id, step))
  return desk
}
