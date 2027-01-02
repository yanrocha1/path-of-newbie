import type {
  Poe2AscendancyOptions,
  Poe2AscendancyRequest,
  Poe2AssumptionValues,
  Poe2CalculatedStats,
  Poe2CheckUp,
  Poe2EngineUnavailableReason,
  Poe2FlaskValues,
  Poe2GemGain,
  Poe2GemUpgrades,
  Poe2HittingSkill,
  Poe2ItemModValuesResult,
  Poe2NotCounted,
  Poe2OptimizedBuild,
  Poe2OptimizeOptions,
  Poe2PhaseReading,
  Poe2PhaseSelection,
  Poe2PieceJudgement,
  Poe2PieceTargetOptions,
  Poe2PieceTargets,
  Poe2PieceWishes,
  Poe2PieceWishesRequest,
  Poe2PlanStep,
  Poe2SupportValues,
  Poe2TreeUpgrades,
  Poe2UnreadReason
} from '../../../shared/poe2/engine'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { findAscendancyOptions } from './build-ascendancy-options'
import { optimizeBuild } from './build-optimizer'
import { searchInTurns } from './build-optimizer-turns'
import { gemGains } from './build-gem-gains'
import { gemUpgrades } from './build-gem-upgrades'
import { findHittingSupports } from './build-hitting-supports'
import { judgePiece } from './build-piece-judgement'
import { findPieceTargets } from './build-piece-targets'
import { findPieceWishes } from './build-piece-wishes'
import { planInSteps } from './build-plan-steps'
import { buildCheckUp } from './pob-engine-check-up'
import { mapErrorToReason } from './pob-engine-guard'
import {
  itemModValues,
  supportValues,
  treeUpgrades,
  type EngineReading
} from './pob-engine-readings'
import { flaskValues } from './pob-engine-flasks'
import { assumptionValues, notCounted } from './pob-engine-not-counted'
import { normalizeEngineSnapshot } from './pob-engine-stats-normalize'
import { phaseSelectionKey } from './pob-engine-summary-sync'

export type ReadyBuild = {
  readonly xml: string
  readonly fp: string
  readonly phase: Poe2PhaseSelection
  /** How many builds had arrived when this one was read. */
  readonly arrival: number
}

/** What the readings need from the service, which owns the worker and the build. */
export type PhaseReadingsHost = {
  readonly inTurn: <T>(task: () => Promise<T>) => Promise<T>
  /** Leaves out the time a turn waited for who copies items. */
  readonly clock?: () => number
  /** Of the stage on the screens, unless another is asked for. */
  readonly readyBuild: (
    phaseOf?: () => Poe2PhaseSelection
  ) => Promise<ReadyBuild | { readonly reason: Poe2EngineUnavailableReason }>
  readonly canRunWorker: () => Promise<boolean>
  /** False once another build arrived, even if the worker was still loading this one. */
  readonly isLatest: (build: ReadyBuild) => boolean
  /** Runs on the build as it is in the file, without any simulated swap. */
  readonly read: <T>(reading: EngineReading<T>, build: ReadyBuild) => Promise<T | null>
}

const numbersWith =
  (weaponSet: 1 | 2 | undefined): EngineReading<Poe2CalculatedStats> =>
  async (send) =>
    normalizeEngineSnapshot(
      await send({ op: 'recalc', ...(weaponSet && { params: { weaponSet } }) })
    ).stats

const notRead = (reason: Poe2UnreadReason): Poe2PhaseReading<never> => ({
  status: 'not-calculated',
  reason
})

/** Numbers for the phase in view that never change the ones on the screen. */
export class PhaseReadings {
  private readonly cache = new BoundedMap<string, unknown>({ maxEntries: 40 })
  private readonly host: PhaseReadingsHost

  constructor(host: PhaseReadingsHost) {
    this.host = host
  }

  clear(): void {
    this.cache.clear()
  }

  /** The numbers of `phase`, whatever stage is on the screens. `activeWeaponSet` says with which
   *  weapons: when no skill works with those of the phase, they are of the others. */
  numbersAt(phase: Poe2PhaseSelection): Promise<Poe2PhaseReading<Poe2CalculatedStats>> {
    return this.read('numbers', numbersWith(phase.weaponSet), 'engine-error', phase)
  }

  /** What each mod is worth on one worn piece. */
  itemModValues(slot: string): Promise<Poe2ItemModValuesResult> {
    return this.read(`piece|${slot}`, itemModValues(slot), 'unsupported-piece')
  }

  /** What each support the real game accepts is worth in one skill (1-based, as in the file). */
  supportValues(group: number): Promise<Poe2PhaseReading<Poe2SupportValues>> {
    return this.read(`skill|${group}`, supportValues(group), 'unsupported-skill')
  }

  /** What each passive is worth, and whole swaps already measured together. */
  treeUpgrades(): Promise<Poe2PhaseReading<Poe2TreeUpgrades>> {
    return this.read('tree', treeUpgrades, 'engine-error')
  }

  /** What each skill gem gives at the best level and quality the person can already use. */
  gemUpgrades(): Promise<Poe2PhaseReading<Poe2GemUpgrades>> {
    return this.read('gems', gemUpgrades, 'engine-error')
  }

  /** What one level of each skill gem gives. In turns, so a copied item never waits for all of it. */
  gemGains(signal?: AbortSignal): Promise<Poe2PhaseReading<readonly Poe2GemGain[]>> {
    return searchInTurns(this.host, gemGains, signal)
  }

  /** What the build has and the numbers leave out. */
  notCounted(): Promise<Poe2PhaseReading<Poe2NotCounted>> {
    return this.read('not-counted', notCounted, 'engine-error')
  }

  /** What the build lacks, the most urgent first: a warning, never part of a plan. */
  checkUp(): Promise<Poe2PhaseReading<Poe2CheckUp>> {
    return this.read('check-up', buildCheckUp, 'engine-error')
  }

  /** How much the numbers lean on what the person marked, or did not mark, about the fight. */
  assumptionValues(): Promise<Poe2PhaseReading<Poe2AssumptionValues>> {
    return this.read('assumptions', assumptionValues, 'engine-error')
  }

  /** What each flask and charm changes while it lasts, with the texts the person pasted. */
  flaskValues(pieces: readonly string[] = []): Promise<Poe2PhaseReading<Poe2FlaskValues>> {
    return this.read(`flasks|${JSON.stringify(pieces)}`, flaskValues(pieces), 'engine-error')
  }

  /** The best supports, passives and pasted pieces together. Takes a minute or two, without holding
   *  the engine. */
  optimize(
    options: Poe2OptimizeOptions,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<Poe2OptimizedBuild>> {
    return searchInTurns(this.host, (send) => optimizeBuild(send, options, this.host.clock), signal)
  }

  /** The plan `optimize` found, in small steps to take one at a time. */
  planSteps(
    built: Poe2OptimizedBuild,
    options: Pick<Poe2OptimizeOptions, 'goal' | 'sparePoints'>,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<readonly Poe2PlanStep[]>> {
    return searchInTurns(this.host, (send) => planInSteps(send, built, options), signal)
  }

  /** Whether one copied item is worth wearing, and why. A new copy should stop the one before. */
  judgePiece(raw: string, signal?: AbortSignal): Promise<Poe2PhaseReading<Poe2PieceJudgement>> {
    return searchInTurns(this.host, (send) => judgePiece(send, raw), signal)
  }

  /** Which piece to change first, and what to look for in it. For the link, `itemModValues`. */
  pieceTargets(
    options: Poe2PieceTargetOptions,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<Poe2PieceTargets>> {
    return searchInTurns(this.host, (send) => findPieceTargets(send, options), signal)
  }

  /** What to look for in one worn piece, kept while the build stays the same. In short questions, each
   *  in its own turn, so a copied item never waits for the whole of it. */
  async pieceWishes(
    asked: Poe2PieceWishesRequest,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<Poe2PieceWishes>> {
    const build = await this.host.inTurn(() => this.host.readyBuild())
    if ('reason' in build) {
      return notRead(build.reason)
    }
    const phaseKey = phaseSelectionKey(build.phase)
    const cacheKey = `${build.fp}|${phaseKey}|wishes|${asked.slot}|${asked.level}`
    const cached = this.cache.get(cacheKey)
    if (cached) {
      return { status: 'calculated', phaseKey, values: cached as Poe2PieceWishes }
    }
    const found = await searchInTurns(this.host, (send) => findPieceWishes(send, asked), signal)
    if (found.status === 'calculated' && found.phaseKey === phaseKey && this.host.isLatest(build)) {
      this.cache.set(cacheKey, found.values)
    }
    return found
  }

  /** Supports for the skills that hit outside the damage of the build, never part of a plan. */
  hittingSupports(signal?: AbortSignal): Promise<Poe2PhaseReading<readonly Poe2HittingSkill[]>> {
    return searchInTurns(this.host, findHittingSupports, signal)
  }

  /** Other ways to spend the ascendancy points: a choice for the person, never part of a plan. */
  ascendancyOptions(
    options: Poe2AscendancyRequest,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<Poe2AscendancyOptions>> {
    return searchInTurns(this.host, (send) => findAscendancyOptions(send, options), signal)
  }

  private read<T>(
    name: string,
    reading: EngineReading<T>,
    unsupported: Poe2UnreadReason,
    phase?: Poe2PhaseSelection
  ): Promise<Poe2PhaseReading<T>> {
    return this.host.inTurn(() => this.readOnce(name, reading, unsupported, 2, phase))
  }

  private async readOnce<T>(
    name: string,
    reading: EngineReading<T>,
    unsupported: Poe2UnreadReason,
    tries: number,
    phase?: Poe2PhaseSelection
  ): Promise<Poe2PhaseReading<T>> {
    const build = await this.host.readyBuild(phase && (() => phase))
    if ('reason' in build) {
      return notRead(build.reason)
    }
    const phaseKey = phaseSelectionKey(build.phase)
    const cacheKey = `${build.fp}|${phaseKey}|${name}`
    const cached = this.cache.get(cacheKey)
    if (cached) {
      return { status: 'calculated', phaseKey, values: cached as T }
    }
    if (!(await this.host.canRunWorker())) {
      return notRead('low-memory')
    }
    try {
      const values = await this.host.read(reading, build)
      // Only a new build can arrive halfway: phases and swaps wait their turn.
      if (!this.host.isLatest(build)) {
        return tries > 1
          ? await this.readOnce(name, reading, unsupported, tries - 1, phase)
          : notRead('engine-error')
      }
      if (!values) {
        return notRead(unsupported)
      }
      this.cache.set(cacheKey, values)
      return { status: 'calculated', phaseKey, values }
    } catch (error) {
      return notRead(mapErrorToReason(error))
    }
  }
}
