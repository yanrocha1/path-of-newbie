import { create } from 'zustand'
import type {
  FileAnswer,
  UpdatePress,
  VersionAnswer,
  VersionState
} from '../../../../shared/poe2/app-version'

/** What main says of a later version. Null until it said something. `file`: what came of the file the
 *  person picked last. `notOpened`: the download page did not open. */
export const useVersion = create<{
  state: VersionState | null
  file: Exclude<FileAnswer, 'cancelled'> | null
  notOpened: boolean
}>(() => ({ state: null, file: null, notOpened: false }))

/** What was said of the file of one version says nothing of another's. */
const take = (state: VersionState): void =>
  useVersion.setState((old) =>
    old.state?.offer?.version === state.offer?.version
      ? { state }
      : { state, file: null, notOpened: false }
  )

export function watchVersion(): () => void {
  const { poe2Version } = window.api
  const stop = poe2Version.onChanged(take)
  void poe2Version
    .get()
    .then(take, (error: unknown) => console.error('[poe2] the new version did not answer', error))
  return stop
}

export async function turnVersionNotice(on: boolean): Promise<boolean> {
  try {
    take(await window.api.poe2Version.setOn(on))
    return true
  } catch (error) {
    console.error('[poe2] the notice of new versions was not changed', error)
    return false
  }
}

export const askForVersion = (): Promise<VersionAnswer> =>
  window.api.poe2Version.askNow().catch(() => 'failed' as const)

export async function downloadVersion(): Promise<void> {
  const isOpen = await window.api.poe2Version.download().catch(() => false)
  // With no page opened nothing new was downloaded: what was said of the file still holds.
  useVersion.setState(isOpen ? { notOpened: false, file: null } : { notOpened: true })
}

/** How it goes comes from main, like the rest. */
export async function pressUpdate(press: UpdatePress): Promise<void> {
  useVersion.setState({ file: null, notOpened: false })
  try {
    await window.api.poe2Version.step(press)
  } catch (error) {
    console.error('[poe2] the update did not answer', error)
  }
}

export async function checkDownloaded(): Promise<void> {
  const file = await window.api.poe2Version.checkFile().catch(() => 'unreadable' as const)
  if (file !== 'cancelled') {
    useVersion.setState({ file, notOpened: false })
  }
}

export function closeVersionNotice(): void {
  window.api.poe2Version
    .dismiss()
    .catch((error: unknown) => console.error('[poe2] the new version was not closed', error))
}
