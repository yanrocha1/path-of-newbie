import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import type { UpdatePress, UpdateProblem, VersionState } from '../../../../shared/poe2/app-version'
import type { TextKey, useText } from '../i18n/use-text'
import { downloadVersion, pressUpdate } from './version-store'

type Action = { readonly label: TextKey; readonly press: () => void }

/** The update done by the app, for the notice and for the settings alike. */
export type UpdateView = {
  readonly text: string | null
  readonly isBad: boolean
  readonly percent: number | null
  /** The first one is the one the person came for. */
  readonly actions: readonly Action[]
  /** It may be left for another time. */
  readonly canWait: boolean
}

const PROBLEMS: Readonly<Record<UpdateProblem, TextKey>> = {
  internet: 'updateNoInternet',
  place: 'updateOtherPlace',
  wrong: 'updateWrongFile',
  disk: 'updateNoDisk',
  notOpened: 'updateNotOpened'
}

const step = (press: UpdatePress) => (): void => void pressUpdate(press)

/** Null when this version comes by the browser: nobody published it where the app may download it, or
 *  the person went that way. */
export function updateView(
  { offer, update, opened }: VersionState,
  t: ReturnType<typeof useText>['t']
): UpdateView | null {
  if (!offer?.canGet || opened) {
    return null
  }
  const none = { text: null, isBad: false, percent: null, actions: [], canWait: true }
  switch (update.kind) {
    case 'idle':
      return { ...none, actions: [{ label: 'updateGet', press: step('get') }] }
    case 'downloading':
      return {
        ...none,
        text: update.isStalled
          ? t('downloadStalled')
          : t('updateGetting', {
              percent: update.percent,
              size: Math.ceil((offer.size ?? 0) / 1024 ** 2)
            }),
        percent: update.percent,
        actions: [
          ...(update.isStalled ? [{ label: 'updateAgain', press: step('get') } as const] : []),
          { label: 'updateCancel', press: step('cancel') }
        ],
        canWait: false
      }
    case 'ready':
      return {
        ...none,
        text: t(update.isPlaying ? 'updatePlaying' : 'updateReady'),
        actions: [{ label: 'updateInstall', press: step('install') }]
      }
    case 'installing':
      return { ...none, text: t('updateInstalling'), canWait: false }
    case 'failed':
      return {
        ...none,
        text: t(PROBLEMS[update.why], { version: POE2_APP_IDENTITY.version }),
        isBad: true,
        actions: [
          { label: 'updateAgain', press: step('get') },
          { label: 'updateBrowser', press: () => void downloadVersion() }
        ]
      }
  }
}
