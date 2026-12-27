import type { Poe2Build, Poe2KeptBuild } from '../../../shared/poe2/build'
import type { FetchPobBuildDeps } from './build-links'
import type { PlannerGameData } from './planner-game-data'

export type Poe2BuildStoreOptions = {
  readonly userDataDir: string
  readonly companionSummaryPath?: string
  readonly now?: () => string
  readonly fetchDeps?: FetchPobBuildDeps
  /** What the ids in a file of the game's planner mean. */
  readonly plannerData?: () => Promise<PlannerGameData>
  readonly onChanged?: (build: Poe2Build | null) => void
  /** Always before `onChanged`. */
  readonly onKept?: (kept: readonly Poe2KeptBuild[]) => void
}

/** The build made of the others is safe: one that stays beside it is no failure of the join. */
export const tellNotRemoved = (error: unknown): void =>
  console.error('[poe2] a build inside another did not leave the list', error)

export const tellListNotKept = (error: unknown): void =>
  console.error('[poe2] the list of builds was not kept', error)
