import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  cancelManagedRuntimeInstall,
  installManagedRuntime,
  observeManagedRuntimeInstall,
  readManagedRuntimeInstall,
  subscribeManagedRuntimeInstalls,
  type ManagedRuntimeInstallSubject
} from '@/runtime/hosts/installation/managed-runtime-install-status'
import { AI_GUIDES } from './ai-guide'
import type { AiEntry } from './ai-registry'
import { programDownload, type ProgramDownload } from './program-download'

/** Nothing at all for this long: the internet stopped, though the host still waits for it. */
const STALL_MS = 20_000

/** Whether that download stopped coming. It is over with the first new byte: the host beginning again
 *  from nothing is not one. */
function useStalled(id: string | null, bytes: number): boolean {
  const [stalled, setStalled] = useState<{ id: string; bytes: number } | null>(null)
  useEffect(() => {
    if (id === null) {
      return
    }
    const timer = setTimeout(() => setStalled({ id, bytes }), STALL_MS)
    return () => clearTimeout(timer)
  }, [id, bytes])
  return stalled !== null && stalled.id === id && (bytes === stalled.bytes || bytes === 0)
}

/**
 * The app's own copy of the AI's official program: fetched from the company's release, checked
 * against its published checksum and kept in the app's folder. Nothing starts without `start`.
 */
export function useProgramDownload(ai: AiEntry): {
  download: ProgramDownload
  /** Conversations run the app's own copy, so downloading again replaces the one in use. */
  usesOwnCopy: boolean
  start: () => Promise<void>
  /** Nothing has come for a while. */
  isStalled: boolean
  /** Drops the download that stopped and begins another. */
  startAgain: () => Promise<void>
  cancel: () => void
} {
  const subject = useMemo<ManagedRuntimeInstallSubject>(
    () => ({ target: { kind: 'local' }, runtimeId: null, agent: ai.agent }),
    [ai.agent]
  )
  const byHand = AI_GUIDES[ai.id].byHand === true
  useEffect(() => (byHand ? undefined : observeManagedRuntimeInstall(subject)), [byHand, subject])
  const snapshot = useSyncExternalStore(subscribeManagedRuntimeInstalls, () =>
    readManagedRuntimeInstall(subject)
  )
  const state = snapshot.kind === 'known' ? snapshot.state : null
  const download = useMemo(() => programDownload(state), [state])
  const operation = state?.operation?.phase === 'downloading' ? state.operation : null
  const isStalled = useStalled(operation?.id ?? null, operation?.downloadedBytes ?? 0)
  return {
    download,
    isStalled,
    startAgain: async () => {
      if (download.kind === 'running') {
        await cancelManagedRuntimeInstall(subject, download.operationId)
      }
      await installManagedRuntime(subject)
    },
    usesOwnCopy: state?.source === 'managed',
    start: () => installManagedRuntime(subject),
    cancel: () => {
      if (download.kind === 'running') {
        cancelManagedRuntimeInstall(subject, download.operationId).catch((error: unknown) =>
          console.error('[poe2] the download was not cancelled', error)
        )
      }
    }
  }
}
