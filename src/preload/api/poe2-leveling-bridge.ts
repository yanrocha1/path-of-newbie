import { ipcRenderer } from 'electron'
import { POE2_LEVELING_CHANNELS } from '../../shared/poe2/leveling/leveling-ipc'
import type { PreloadApi } from '../api-types'

export const poe2LevelingApi = {
  get: () => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.get),
  mark: (step, done) => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.mark, step, done),
  choose: (step, option) => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.choose, step, option),
  tookAll: (all) => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.tookAll, all),
  useOwn: (own) => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.useOwn, own),
  readCampaign: () => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.readCampaign),
  sayCampaign: (answer, whose) =>
    ipcRenderer.invoke(POE2_LEVELING_CHANNELS.sayCampaign, answer, whose),
  matchGame: (request, of, set) =>
    ipcRenderer.invoke(POE2_LEVELING_CHANNELS.matchGame, request, of, set),
  tookRest: (of) => ipcRenderer.invoke(POE2_LEVELING_CHANNELS.tookRest, of),
  onChanged: (callback) => {
    const listener = (): void => callback()
    ipcRenderer.on(POE2_LEVELING_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_LEVELING_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2Leveling']
