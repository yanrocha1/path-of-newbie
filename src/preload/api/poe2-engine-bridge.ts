import { ipcRenderer } from 'electron'
import { isPoe2PhaseCalculationResult, POE2_ENGINE_CHANNELS } from '../../shared/poe2/engine'
import type { PreloadApi } from '../api-types'

export const poe2EngineApi = {
  getCalculated: () => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.getCalculated),
  selectPhase: (selection) => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.selectPhase, selection),
  swapItem: (params) => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.swapItem, params),
  swapNode: (params) => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.swapNode, params),
  undo: () => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.undo),
  numbersAt: (selection) => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.numbersAt, selection),
  checkUp: () => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.checkUp),
  pieceWishes: (asked) => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.pieceWishes, asked),
  gemGains: () => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.gemGains),
  stopGemGains: () => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.stopGemGains),
  getTreeData: (version) => ipcRenderer.invoke(POE2_ENGINE_CHANNELS.getTreeData, version),
  onChanged: (callback) => {
    const listener = (_event: unknown, payload: unknown): void => {
      if (isPoe2PhaseCalculationResult(payload)) {
        callback(payload)
      }
    }
    ipcRenderer.on(POE2_ENGINE_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_ENGINE_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Engine']
