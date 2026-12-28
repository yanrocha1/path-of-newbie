import type { ManagedRuntimeInstallState } from '../../../../shared/agent-launch/installation/managed-runtime-install'

const runtime = window.api.runtime

/** The download of an AI's program begins, and stays halfway: nothing is fetched. */
export function pretendDownload(): void {
  const halfway: ManagedRuntimeInstallState = {
    agent: '',
    revision: 1,
    available: true,
    version: '1.0.0',
    installedVersion: null,
    installedCurrent: false,
    source: null,
    operation: {
      id: 'pretend',
      kind: 'install',
      phase: 'downloading',
      downloadedBytes: 58_000_000,
      totalBytes: 130_000_000
    }
  }
  const call: typeof runtime.call = async (request) =>
    request.method === 'managedRuntime.install'
      ? { id: 'pretend', ok: true, result: halfway, _meta: { runtimeId: 'pretend' } }
      : runtime.call(request)
  Reflect.set(window.api, 'runtime', { ...runtime, call })
}
