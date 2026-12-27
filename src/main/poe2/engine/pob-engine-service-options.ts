import type { Poe2PhaseCalculationResult } from '../../../shared/poe2/engine'
import type { Poe2BuildStore } from '../build/build-store'
import type { PobEngineControllerOptions } from './pob-engine-controller'
import type { PobEngineLaunchGuardDeps } from './pob-engine-guard'
import type { PobEngineResourcePaths } from './pob-engine-paths'
import type { SpawnPobEngineProcess } from './pob-engine-process'

export type PobEngineServiceOptions = {
  readonly buildStore: Poe2BuildStore
  readonly spawnProcess?: SpawnPobEngineProcess
  readonly resourcePaths?: PobEngineResourcePaths
  readonly memoryGuard?: PobEngineLaunchGuardDeps
  readonly enabled?: boolean
  readonly controllerOptions?: Partial<
    Omit<PobEngineControllerOptions, 'spawnConfig' | 'spawnProcess'>
  >
  readonly onChanged?: (result: Poe2PhaseCalculationResult) => void
}
