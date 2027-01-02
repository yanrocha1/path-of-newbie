import { ipcMain } from 'electron'
import { isPortugueseItem, itemAlone } from '../../../shared/poe2/copied-item'
import {
  isSwapId,
  POE2_SWAP_CHANNELS,
  WINDOW_REFUSALS,
  swapRequest,
  type SwapAnswer,
  type SwapRequest
} from '../../../shared/poe2/swap'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { tellSwapsFrom } from '../chat/carry-over'
import type { Poe2BuildStore } from '../build/build-store'
import type { PobEngineService } from '../engine/pob-engine-service'
import { itemInEnglish } from '../item-language'
import { supportGemReader } from './support-gems'
import { SwapDesk } from './swap-desk'
import { swapEngine } from './swap-engine'
import { checkSwapsWith, noteCard, noteWindow } from './swap-told'
import type { PlanDesk } from '../plan/plan-desk'
import { registerPoe2PlanHandlers } from '../plan/plan-ipc'

/** Registers the swaps the conversation suggests, alone or as the steps of a plan. The window sends names and the person's item;
 *  never a path, a number of the build or its text. */
export function registerPoe2SwapHandlers(
  store: Poe2BuildStore,
  service: Pick<PobEngineService, 'borrow' | 'borrowShown' | 'plans' | 'getTreeData' | 'pobRoot'>
): { readonly plans: PlanDesk } {
  const readSupports = supportGemReader(service.pobRoot)
  const desk = new SwapDesk({
    store,
    engine: swapEngine(service),
    readSupports,
    readTree: (version) => service.getTreeData(version)
  })
  tellSwapsFrom(desk)
  const plans = registerPoe2PlanHandlers(store, service, desk, readSupports)

  const check = async (request: SwapRequest): Promise<SwapAnswer> => {
    // The engine and the build's file only know the game's English.
    const item =
      request.itemText !== null && isPortugueseItem(request.itemText)
        ? await itemInEnglish(itemAlone(request.itemText))
        : null
    return !item
      ? desk.check(request)
      : item.missed.length > 0
        ? { status: 'refused', reason: 'lines-missed', name: item.missed.join(' / ') }
        : desk.check({ ...request, itemText: item.text })
  }
  checkSwapsWith(check)

  const handle = <T>(
    channel: string,
    read: (raw: unknown) => T | null,
    run: (input: T) => Promise<SwapAnswer>
  ): void => {
    ipcMain.handle(channel, (event, raw: unknown): Promise<SwapAnswer> => {
      if (!isOrcaAppWindowRenderer(event.sender)) {
        throw new Error('Unauthorized renderer for PoE 2 swap IPC')
      }
      const input = read(raw)
      if (input === null) {
        throw new Error('Invalid PoE 2 swap request')
      }
      return run(input)
    })
  }
  const swapId = (raw: unknown): string | null => (isSwapId(raw) ? raw : null)

  handle(POE2_SWAP_CHANNELS.check, swapRequest, async (request) => {
    const answer = await check(request)
    noteCard(request, answer)
    return answer
  })
  handle(POE2_SWAP_CHANNELS.accept, swapId, (id) => desk.accept(id))
  handle(POE2_SWAP_CHANNELS.undo, swapId, (id) => desk.undo(id))
  ipcMain.handle(POE2_SWAP_CHANNELS.refused, (event, id: unknown, why: unknown): void => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for PoE 2 swap IPC')
    }
    const reason = WINDOW_REFUSALS.find((one) => one === why)
    if (!isSwapId(id) || !reason) {
      throw new Error('Invalid PoE 2 swap request')
    }
    noteWindow(id, reason)
  })
  return { plans }
}
