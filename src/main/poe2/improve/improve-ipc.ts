import { app, ipcMain } from 'electron'
import { POE2_IMPROVE_CHANNELS, type ImproveState } from '../../../shared/poe2/improve'
import { improveDetails } from '../../../shared/poe2/improve/improve-told'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { Poe2BuildStore } from '../build/build-store'
import type { PobEngineService } from '../engine/pob-engine-service'
import { onlyApp, quietly } from '../live/live-ipc-guards'
import type { registerPoe2Live } from '../live/live-ipc'
import { registerPieceWishes } from '../live/piece-wishes-ipc'
import { mayTellAi } from '../live/live-telling'
import { tellImprovedFrom } from '../plan/plan-ahead'
import type { PlanDesk } from '../plan/plan-desk'
import { ImproveDesk } from './improve-desk'
import { improveEngine } from './improve-engine'

/** Registers what to look for in each piece, and with it what to improve, found without any AI. The window sends nothing but the three asks. */
export function registerPoe2Improve(
  store: Poe2BuildStore,
  service: Pick<PobEngineService, 'readAs' | 'borrowShown' | 'plans' | 'getTreeData' | 'readings'>,
  plans: PlanDesk,
  live: Pick<
    ReturnType<typeof registerPoe2Live>,
    'wishes' | 'improving' | 'desk' | 'onPieces' | 'onState'
  >
): void {
  registerPieceWishes(service, live.wishes)
  const desk = new ImproveDesk({
    store,
    plans,
    engine: improveEngine(service, live.improving),
    onChanged: (state) => sendToTrustedUIRenderer(POE2_IMPROVE_CHANNELS.changed, state)
  })
  live.onPieces(() => desk.look())
  live.onState(() => desk.look())
  tellImprovedFrom(async () => improveDetails(await desk.get(), mayTellAi(live.desk.state())))
  app.once('will-quit', () => desk.close())

  const handle = (channel: string, run: () => Promise<ImproveState>): void => {
    ipcMain.handle(channel, (event, ...raw: unknown[]) => {
      onlyApp(event)
      if (raw.length > 0) {
        throw new Error('Invalid PoE 2 improve request')
      }
      return quietly(run())
    })
  }
  handle(POE2_IMPROVE_CHANNELS.start, () => desk.start())
  handle(POE2_IMPROVE_CHANNELS.stop, () => desk.stop())
  handle(POE2_IMPROVE_CHANNELS.get, () => desk.get())
}
