import { ipcRenderer } from 'electron'
import { POE2_LIVE_CHANNELS, type LiveState, type OwnPieces } from '../../shared/poe2/live'
import type { PreloadApi } from '../api-types'

function listen<T>(channel: string, callback: (value: T) => void): () => void {
  const listener = (_event: unknown, value: T): void => callback(value)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

export const poe2LiveApi = {
  get: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.get),
  setOn: (on) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.setOn, on),
  setAi: (ai) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.setAi, ai),
  chooseFolder: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.chooseFolder),
  answer: (answer) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.answer, answer),
  playing: (build) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.playing, build),
  correct: (points) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.correct, points),
  mark: (click) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.mark, click),
  undoMark: (of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.undoMark, of),
  sayRoom: (said) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.sayRoom, said),
  levelDone: (done) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.levelDone, done),
  onChanged: (callback) => listen<LiveState>(POE2_LIVE_CHANNELS.changed, callback),
  numbers: (weaponSet) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.numbers, weaponSet),
  lastNumbers: (weaponSet) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.lastNumbers, weaponSet),
  numbersWith: (place) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.numbersWith, place),
  ahead: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.ahead),
  whereToGet: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.whereToGet),
  shots: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.shots),
  getPieces: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.getPieces),
  wear: (pieces, of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.wear, pieces, of),
  undoWear: (of, last) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.undoWear, of, last),
  sayAttributes: (said, of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.sayAttributes, said, of),
  rightPlace: (piece, to, of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.rightPlace, piece, to, of),
  passWeapons: (passes, of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.passWeapons, passes, of),
  takeOff: (slots, of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.takeOff, slots, of),
  sayBare: (slots, of) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.sayBare, slots, of),
  givePieces: (given) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.givePieces, given),
  forgetPieces: () => ipcRenderer.invoke(POE2_LIVE_CHANNELS.forgetPieces),
  movePieces: (moved) => ipcRenderer.invoke(POE2_LIVE_CHANNELS.movePieces, moved),
  onPiecesChanged: (callback) => listen<OwnPieces>(POE2_LIVE_CHANNELS.piecesChanged, callback)
} satisfies PreloadApi['poe2Live']
