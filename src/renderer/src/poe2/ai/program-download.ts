import type { ManagedRuntimeInstallState } from '../../../../shared/agent-launch/installation/managed-runtime-install'

export type DownloadProblem =
  | 'downloadCancelled'
  | 'downloadOffline'
  | 'downloadNoSpace'
  | 'downloadBlocked'
  | 'downloadWontRun'
  | 'downloadFailed'

export type ProgramDownload =
  | { kind: 'idle'; problem: DownloadProblem | null }
  | {
      kind: 'running'
      operationId: string
      /** Null once everything arrived and the app is unpacking and checking it. */
      megabytes: { done: number; total: number | null } | null
    }
  | { kind: 'done' }

const megabytes = (bytes: number): number => Math.round(bytes / 1_000_000)

/** The program never got to run, or its file was held or gone right after it was written: on Windows
 *  that is an antivirus or Smart App Control. "signal unknown" is how the host says it never ran. */
const BLOCKED = /signal unknown|\b(?:EPERM|EACCES|EBUSY|ENOENT|UNKNOWN)\b/

/** The host words its failures for programmers; the player gets one of ours. */
export function downloadProblem(message: string | undefined): DownloadProblem {
  if (/free disk space|ENOSPC/i.test(message ?? '')) {
    return 'downloadNoSpace'
  }
  if (BLOCKED.test(message ?? '')) {
    return 'downloadBlocked'
  }
  if (/couldn't start on this host|not available/i.test(message ?? '')) {
    return 'downloadWontRun'
  }
  return /network|couldn't download|net::|lookup failed|fetch/i.test(message ?? '')
    ? 'downloadOffline'
    : 'downloadFailed'
}

/** Where the download of the AI's official program stands. */
export function programDownload(state: ManagedRuntimeInstallState | null): ProgramDownload {
  const operation = state?.operation
  if (!operation || operation.kind !== 'install') {
    return { kind: 'idle', problem: null }
  }
  switch (operation.phase) {
    case 'downloading':
      return {
        kind: 'running',
        operationId: operation.id,
        megabytes: {
          done: megabytes(operation.downloadedBytes),
          total: operation.totalBytes ? megabytes(operation.totalBytes) : null
        }
      }
    case 'extracting':
    case 'verifying':
      return { kind: 'running', operationId: operation.id, megabytes: null }
    case 'succeeded':
      return { kind: 'done' }
    case 'cancelled':
      return { kind: 'idle', problem: 'downloadCancelled' }
    default:
      return { kind: 'idle', problem: downloadProblem(operation.error) }
  }
}
