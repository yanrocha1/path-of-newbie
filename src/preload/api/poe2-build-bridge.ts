import { ipcRenderer } from 'electron'
import {
  isPoe2Build,
  POE2_BUILD_CHANNELS,
  type Poe2BroughtNews,
  type Poe2KeptBuild
} from '../../shared/poe2/build'
import type { PreloadApi } from '../api-types'

export const poe2BuildApi = {
  getCurrent: () => ipcRenderer.invoke(POE2_BUILD_CHANNELS.getCurrent),
  importCode: (code) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.importCode, code),
  importLink: (url) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.importLink, url),
  importFile: () => ipcRenderer.invoke(POE2_BUILD_CHANNELS.importFile),
  importDropped: (fileName, text) =>
    ipcRenderer.invoke(POE2_BUILD_CHANNELS.importDropped, fileName, text),
  listFound: () => ipcRenderer.invoke(POE2_BUILD_CHANNELS.listFound),
  importFound: (id) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.importFound, id),
  listBrought: () => ipcRenderer.invoke(POE2_BUILD_CHANNELS.listBrought),
  importBrought: (id, beside) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.importBrought, id, beside),
  keepFiles: (files) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.keepFiles, files),
  keepFound: (ids) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.keepFound, ids),
  partsOf: (id) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.partsOf, id),
  joinParts: (request) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.joinParts, request),
  listKept: () => ipcRenderer.invoke(POE2_BUILD_CHANNELS.listKept),
  useKept: (id) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.useKept, id),
  removeKept: (id) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.removeKept, id),
  keepStage: (importedAt, stage) =>
    ipcRenderer.invoke(POE2_BUILD_CHANNELS.keepStage, importedAt, stage),
  renameKept: (id, label) => ipcRenderer.invoke(POE2_BUILD_CHANNELS.renameKept, id, label),
  linkCharacter: (character, id) =>
    ipcRenderer.invoke(POE2_BUILD_CHANNELS.linkCharacter, character, id),
  keepRooms: (importedAt, rooms) =>
    ipcRenderer.invoke(POE2_BUILD_CHANNELS.keepRooms, importedAt, rooms),
  keepPace: (importedAt, pace) =>
    ipcRenderer.invoke(POE2_BUILD_CHANNELS.keepPace, importedAt, pace),
  keepMarked: (importedAt, points) =>
    ipcRenderer.invoke(POE2_BUILD_CHANNELS.keepMarked, importedAt, points),
  clear: () => ipcRenderer.invoke(POE2_BUILD_CHANNELS.clear),
  onChanged: (callback) => {
    const listener = (_event: unknown, payload: unknown): void => {
      callback(isPoe2Build(payload) ? payload : null)
    }
    ipcRenderer.on(POE2_BUILD_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_BUILD_CHANNELS.changed, listener)
  },
  onKeptChanged: (callback) => {
    const listener = (_event: unknown, kept: readonly Poe2KeptBuild[]): void => callback(kept)
    ipcRenderer.on(POE2_BUILD_CHANNELS.keptChanged, listener)
    return () => ipcRenderer.removeListener(POE2_BUILD_CHANNELS.keptChanged, listener)
  },
  onBrought: (callback) => {
    const listener = (_event: unknown, news: Poe2BroughtNews): void => callback(news)
    ipcRenderer.on(POE2_BUILD_CHANNELS.brought, listener)
    return () => ipcRenderer.removeListener(POE2_BUILD_CHANNELS.brought, listener)
  }
} satisfies PreloadApi['poe2Build']
