import os from 'node:os'
import { isGameOpen } from '../live/game-open'
import { isOutOfMemory } from './pob-engine-worker-session'
import { Poe2EngineError, type Poe2EngineUnavailableReason } from '../../../shared/poe2/engine'

const GB = 1024 * 1024 * 1024

/** Free memory required to start the PoB2 engine: twice the most it was ever seen to use, 1.1 GB. With
 *  4 GB, a PC of 8 GB, or one of 16 with the game open, never had any number. */
export const MIN_POB_ENGINE_FREE_BYTES = 2 * GB
/** With the game open there is more to lose: it closes by itself when Windows has no more to give. */
export const MIN_POB_ENGINE_FREE_BYTES_IN_GAME = 3 * GB

export type PobEngineLaunchGuardDeps = {
  readonly getFreeMemoryBytes?: () => number
  /** Null when that cannot be known. */
  readonly isGameOpen?: () => Promise<boolean | null>
}

type MemoryInfo = { readonly swapTotal?: number; readonly swapFree?: number }

/** What Windows can still promise to programs. It may end with gigabytes of RAM free, and then the
 *  next program that asks falls. Null when it is not told. */
function windowsPromiseLeft(): number | null {
  const read = (process as { getSystemMemoryInfo?: () => MemoryInfo }).getSystemMemoryInfo
  const { swapTotal = 0, swapFree = -1 } = read?.call(process) ?? {}
  return swapTotal > 0 && swapFree >= 0 && swapFree <= swapTotal ? swapFree * 1024 : null
}

/** Memory the system can hand out now. Outside Windows `os.freemem()` can leave out memory the system
 *  reclaims on demand (macOS file cache) or a container's limit (Linux). */
export function readAvailableMemoryBytes(platform: NodeJS.Platform = process.platform): number {
  return platform === 'win32'
    ? Math.min(os.freemem(), windowsPromiseLeft() ?? Infinity)
    : process.availableMemory()
}

/** Null when that cannot be known. */
export function isGameOpenNow(deps: PobEngineLaunchGuardDeps): Promise<boolean | null> {
  return (deps.isGameOpen ?? (() => isGameOpen(null)))().catch(() => null)
}

/** Whether there is memory to start the engine without putting the game, or the PC, at risk. */
export async function mayStartPobEngine(deps: PobEngineLaunchGuardDeps = {}): Promise<boolean> {
  const free = (deps.getFreeMemoryBytes ?? readAvailableMemoryBytes)()
  if (!Number.isFinite(free) || free < MIN_POB_ENGINE_FREE_BYTES) {
    return false
  }
  if (free >= MIN_POB_ENGINE_FREE_BYTES_IN_GAME) {
    return true
  }
  // Not knowing counts as open.
  return (await isGameOpenNow(deps)) === false
}

/** The engine closed in the middle, which says nothing of what was asked. */
export const hasFallen = (error: unknown): boolean =>
  error instanceof Poe2EngineError && error.code === 'WORKER_CRASHED'

/** The engine works and answered that it cannot do this: asked again, it says the same. */
export function isRefusal(error: unknown): boolean {
  return (
    error instanceof Poe2EngineError &&
    error.code === 'ENGINE_ERROR' &&
    !isOutOfMemory(error.message)
  )
}

export const notCalculated = (phaseKey: string, reason: Poe2EngineUnavailableReason) =>
  ({ status: 'not-calculated', phaseKey, reason }) as const

/** Why the numbers are missing, in the terms the screens know. */
export function mapErrorToReason(error: unknown): Poe2EngineUnavailableReason {
  if (error instanceof Poe2EngineError && error.code === 'TIMEOUT') {
    return 'timeout'
  }
  return 'engine-error'
}
