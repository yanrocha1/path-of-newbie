import { ipcRenderer } from 'electron'
import {
  POE2_COPIED_ITEM_CHANNELS,
  POE2_COPIED_LIST_CHANNELS,
  POE2_LAST_VALUES_CHANNELS,
  type CopiedItemState,
  type CopiedItemWanted,
  type CopiedListState,
  type LastValuesState
} from '../../shared/poe2/copied-item'
import type { PreloadApi } from '../api-types'

function listen<T>(channel: string, callback: (value: T) => void): () => void {
  const listener = (_event: unknown, value: T): void => callback(value)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

export const poe2CopiedItemApi = {
  get: () => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.get),
  setOn: (on) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.setOn, on),
  setAsksSite: (on) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.setAsksSite, on),
  siteTold: (told) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.siteTold, told),
  dismiss: (id) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.dismiss, id),
  checkCloser: (id) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.checkCloser, id),
  linesToAdjust: (id) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.linesToAdjust, id),
  adjust: (id, choice) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.adjust, id, choice),
  dropAdjusted: (id) => ipcRenderer.invoke(POE2_COPIED_ITEM_CHANNELS.dropAdjusted, id),
  onChanged: (callback) => listen<CopiedItemState>(POE2_COPIED_ITEM_CHANNELS.changed, callback),
  onWanted: (callback) => listen<CopiedItemWanted>(POE2_COPIED_ITEM_CHANNELS.wanted, callback)
} satisfies PreloadApi['poe2CopiedItem']

export const poe2LastValuesApi = {
  get: () => ipcRenderer.invoke(POE2_LAST_VALUES_CHANNELS.get),
  searchAgain: (id) => ipcRenderer.invoke(POE2_LAST_VALUES_CHANNELS.searchAgain, id),
  onChanged: (callback) => listen<LastValuesState>(POE2_LAST_VALUES_CHANNELS.changed, callback)
} satisfies PreloadApi['poe2LastValues']

export const poe2CopiedListApi = {
  get: () => ipcRenderer.invoke(POE2_COPIED_LIST_CHANNELS.get),
  watch: (isOpen) => ipcRenderer.invoke(POE2_COPIED_LIST_CHANNELS.watch, isOpen),
  drop: (id) => ipcRenderer.invoke(POE2_COPIED_LIST_CHANNELS.drop, id),
  restart: () => ipcRenderer.invoke(POE2_COPIED_LIST_CHANNELS.restart),
  onChanged: (callback) => listen<CopiedListState>(POE2_COPIED_LIST_CHANNELS.changed, callback)
} satisfies PreloadApi['poe2CopiedList']
