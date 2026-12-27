import { dialog, type BrowserWindow, type MessageBoxOptions } from 'electron'
import { translateMain } from '../../i18n/main-i18n'
import { POE2_APP_IDENTITY } from '../../../shared/poe2/app-identity'

export type GpuFallbackRestartDecision = 'restart' | 'continue'

export function gpuFallbackRestartOptions(): MessageBoxOptions {
  return {
    type: 'warning',
    buttons: [
      translateMain('gpuFallback.restartPrompt.restartButton', 'Restart in Safe Mode'),
      translateMain('gpuFallback.restartPrompt.keepRunningButton', 'Keep Running')
    ],
    defaultId: 0,
    cancelId: 1,
    // poe2: show our app display name in the safe-graphics dialog.
    title: translateMain(
      'gpuFallback.restartPrompt.title',
      `Restart ${POE2_APP_IDENTITY.displayName} in Safe Graphics Mode?`
    ),
    message: translateMain(
      'gpuFallback.restartPrompt.message',
      `${POE2_APP_IDENTITY.displayName}'s graphics process has crashed repeatedly.`
    ),
    detail: translateMain(
      'gpuFallback.restartPrompt.detail',
      `Safe graphics mode disables hardware acceleration and WebGL for this ${POE2_APP_IDENTITY.displayName} version. Terminals and 3D content may render more slowly. Keep Running leaves graphics settings unchanged.`
    )
  }
}

export async function promptForGpuFallbackRestart(
  parentWindow?: BrowserWindow
): Promise<GpuFallbackRestartDecision> {
  const options = gpuFallbackRestartOptions()
  const { response } = parentWindow
    ? await dialog.showMessageBox(parentWindow, options)
    : await dialog.showMessageBox(options)
  return response === 0 ? 'restart' : 'continue'
}
