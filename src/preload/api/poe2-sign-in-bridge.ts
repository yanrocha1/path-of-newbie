import { ipcRenderer } from 'electron'
import {
  POE2_SIGN_IN_CHANNELS,
  type Poe2SignIn,
  type Poe2SignInProvider
} from '../../shared/poe2/sign-in'
import type { PreloadApi } from '../api-types'

export const poe2SignInApi = {
  current: (provider) => ipcRenderer.invoke(POE2_SIGN_IN_CHANNELS.current, provider),
  openAgain: (provider) => ipcRenderer.invoke(POE2_SIGN_IN_CHANNELS.openAgain, provider),
  copyLink: (provider) => ipcRenderer.invoke(POE2_SIGN_IN_CHANNELS.copyLink, provider),
  useCode: (provider) => ipcRenderer.invoke(POE2_SIGN_IN_CHANNELS.useCode, provider),
  sendCode: (provider, code) => ipcRenderer.invoke(POE2_SIGN_IN_CHANNELS.sendCode, provider, code),
  onChanged: (callback) => {
    const listener = (
      _event: unknown,
      provider: Poe2SignInProvider,
      signIn: Poe2SignIn | null
    ): void => callback(provider, signIn)
    ipcRenderer.on(POE2_SIGN_IN_CHANNELS.changed, listener)
    return () => ipcRenderer.removeListener(POE2_SIGN_IN_CHANNELS.changed, listener)
  }
} satisfies PreloadApi['poe2SignIn']
