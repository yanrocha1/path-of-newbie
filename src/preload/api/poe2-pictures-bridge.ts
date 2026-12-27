import { ipcRenderer } from 'electron'
import { POE2_PICTURES_CHANNELS, type PicturesDoor } from '../../shared/poe2/game-pictures'
import type { PreloadApi } from '../api-types'

/** Also all that the second screen and the mini window have of it. */
export const picturesDoor: PicturesDoor = {
  get: (key) => ipcRenderer.invoke(POE2_PICTURES_CHANNELS.get, key),
  onChanged: (callback) => {
    const listener = (_event: unknown, on: boolean): void => callback(on)
    ipcRenderer.on(POE2_PICTURES_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_PICTURES_CHANNELS.changed, listener)
  }
}

export const poe2PicturesApi = {
  ...picturesDoor,
  isOn: () => ipcRenderer.invoke(POE2_PICTURES_CHANNELS.isOn),
  setOn: (on) => ipcRenderer.invoke(POE2_PICTURES_CHANNELS.setOn, on)
} satisfies PreloadApi['poe2Pictures']
