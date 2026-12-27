import type { Poe2PhaseReading, Poe2UnreadReason } from '../../../shared/poe2/engine'
import { mapErrorToReason } from './pob-engine-guard'
import type { PhaseReadingsHost } from './pob-engine-phase-readings'
import type { EngineReading, SendToEngine } from './pob-engine-readings'
import { phaseSelectionKey } from './pob-engine-summary-sync'

class StoppedError extends Error {
  constructor(readonly reason: Poe2UnreadReason) {
    super(reason)
  }
}

/** A search asks PoB2 many things for up to a minute or two, so each question waits its own turn: the person keeps
 *  using the app meanwhile. Another build or stage makes the answer useless, and stops it. */
export async function searchInTurns<T>(
  host: PhaseReadingsHost,
  search: EngineReading<T>,
  signal?: AbortSignal
): Promise<Poe2PhaseReading<T>> {
  let started: { readonly fp: string; readonly phaseKey: string } | null = null
  const send: SendToEngine = (body) =>
    host.inTurn(async () => {
      if (signal?.aborted) {
        throw new StoppedError('cancelled')
      }
      const build = await host.readyBuild()
      if ('reason' in build) {
        throw new StoppedError(started ? 'build-changed' : build.reason)
      }
      const phaseKey = phaseSelectionKey(build.phase)
      started ??= { fp: build.fp, phaseKey }
      if (started.fp !== build.fp || started.phaseKey !== phaseKey) {
        throw new StoppedError('build-changed')
      }
      if (!(await host.canRunWorker())) {
        throw new StoppedError('low-memory')
      }
      const answer = await host.read((ask) => ask(body), build)
      if (!host.isLatest(build)) {
        throw new StoppedError('build-changed')
      }
      return answer
    })
  try {
    const values = await search(send)
    const phaseKey = (started as { readonly phaseKey: string } | null)?.phaseKey ?? ''
    return values
      ? { status: 'calculated', phaseKey, values }
      : { status: 'not-calculated', reason: 'engine-error' }
  } catch (error) {
    const reason = error instanceof StoppedError ? error.reason : mapErrorToReason(error)
    return { status: 'not-calculated', reason }
  }
}
