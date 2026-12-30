import { playedSkill } from '../../../shared/poe2/engine/shown-numbers'
import type {
  Poe2EnginePhaseSnapshot,
  Poe2EngineUnavailableReason,
  Poe2ItemSwapParams,
  Poe2NodeSwapParams,
  Poe2PhaseSelection,
  Poe2SupportSwapParams
} from '../../../shared/poe2/engine'
import type { SwapRefusal, SwapWorse } from '../../../shared/poe2/swap'
import { mapErrorToReason } from '../engine/pob-engine-guard'
import type { PobEngineController } from '../engine/pob-engine-controller'
import type { PobEngineService } from '../engine/pob-engine-service'
import { readUnseen, type SwapUnseen } from './swap-unseen'
import { watchBuild, worseNumbers, type SwapWatched } from './swap-watch'

export type SwapStep =
  | { readonly op: 'item'; readonly params: Poe2ItemSwapParams & { readonly raw: string } }
  | { readonly op: 'node'; readonly params: Poe2NodeSwapParams }
  | { readonly op: 'support'; readonly params: Poe2SupportSwapParams }

export type SwapTrial = {
  /** Tried in order. */
  readonly steps: readonly SwapStep[]
  /** Every point that comes in or out, the ones that leave with another included. */
  readonly points?: { readonly add: readonly number[]; readonly remove: readonly number[] }
}

type Reason = { readonly reason: SwapRefusal }

export type MeasuredSwap = {
  readonly before: Poe2EnginePhaseSnapshot
  readonly after: Poe2EnginePhaseSnapshot
  readonly unseen: SwapUnseen
  /** Null when it could not be read; the swap goes on without it. */
  readonly watched: { readonly before: SwapWatched; readonly after: SwapWatched } | null
  /** What gets worse in the skill that changes, when it is not the main one. */
  readonly own: readonly SwapWorse[]
}

/** All a card needs from the engine; the tests give a pretend one. Nothing here reaches the screen. */
export type SwapEngine = {
  /** Tries it on the saved build; the service loads it clean for the next request. */
  readonly measure: (
    xml: string,
    phase: Poe2PhaseSelection,
    trial: SwapTrial
  ) => Promise<MeasuredSwap | Reason>
  /** Loads another text and reads its numbers. */
  readonly read: (
    savedXml: string,
    xml: string,
    phase: Poe2PhaseSelection
  ) => Promise<Poe2EnginePhaseSnapshot | Reason>
  /** The same, with every number the engine watches. */
  readonly readWatched: (
    savedXml: string,
    xml: string,
    phase: Poe2PhaseSelection
  ) => Promise<
    { readonly reading: Poe2EnginePhaseSnapshot; readonly watched: SwapWatched | null } | Reason
  >
}

type Snapshot = { readonly data: Poe2EnginePhaseSnapshot }
type SwappingEngine = Pick<
  PobEngineController,
  'loadBuild' | 'selectPhase' | 'swapItem' | 'swapNode' | 'swapSupport' | 'read'
>

/** The engine answers a swap it refuses with words of its own, in Portuguese. */
const REFUSED: readonly (readonly [RegExp, SwapRefusal])[] = [
  [/support incompativel/i, 'support-does-not-fit'],
  [/lugar inexistente/i, 'no-free-socket'],
  [/skill desligada/i, 'skill-off'],
  [/skill inexistente/i, 'unknown-skill'],
  [/gem inexistente/i, 'unknown-support'],
  [/o lugar nao e de support/i, 'support-not-there'],
  [/no inexistente/i, 'unknown-point'],
  [/item invalido/i, 'unreadable-item'],
  [/slot inexistente/i, 'wrong-place']
]

export function swapRefusal(error: unknown): SwapRefusal {
  const words = error instanceof Error ? error.message : ''
  return REFUSED.find(([pattern]) => pattern.test(words))?.[1] ?? mapErrorToReason(error)
}

function take(engine: SwappingEngine, step: SwapStep): Promise<Snapshot> {
  switch (step.op) {
    case 'item':
      return engine.swapItem(step.params)
    case 'node':
      return engine.swapNode(step.params)
    case 'support':
      return engine.swapSupport(step.params)
  }
}

/** Never stops a swap: the card then says it could not check. */
async function watch(engine: SwappingEngine): Promise<SwapWatched | null> {
  try {
    return await engine.read(watchBuild)
  } catch (error) {
    console.error('[poe2] what the swap makes worse was not read', error)
    return null
  }
}

/** The build's own numbers are of the main skill; a support may change another one. Runs last, for it
 *  leaves that other skill in the main one's place. */
async function worseInItsSkill(
  engine: SwappingEngine,
  phase: Poe2PhaseSelection,
  { steps }: SwapTrial,
  mainGroup: number
): Promise<readonly SwapWorse[] | null> {
  const [step] = steps
  if (step?.op !== 'support' || step.params.group === mainGroup) {
    return []
  }
  try {
    const chosen = await engine.selectPhase({ ...phase, mainSocketGroup: step.params.group })
    const before = await engine.read(watchBuild)
    for (const one of steps) {
      await take(engine, one)
    }
    const after = await engine.read(watchBuild)
    return before && after
      ? worseNumbers(before, after, playedSkill(chosen.data.stats), true)
      : null
  } catch (error) {
    console.error('[poe2] what the swap makes worse in its skill was not read', error)
    return null
  }
}

const STALE: Reason = { reason: 'stale' }

export function swapEngine(service: Pick<PobEngineService, 'borrow'>): SwapEngine {
  /** Runs on the build that was read, never on one saved in the meantime. */
  const borrow = <T>(
    savedXml: string,
    task: (engine: SwappingEngine) => Promise<T>
  ): Promise<T | Reason | { readonly reason: Poe2EngineUnavailableReason }> =>
    service.borrow<T | Reason>(async (engine, xml) => {
      if (xml !== savedXml) {
        return STALE
      }
      try {
        return await task(engine)
      } catch (error) {
        return { reason: swapRefusal(error) }
      }
    })
  return {
    measure: (xml, phase, trial) =>
      borrow(xml, async (engine) => {
        await engine.loadBuild(xml)
        const before = (await engine.selectPhase(phase)).data
        // On the build as it is: measuring takes the change by itself and leaves nothing behind.
        const unseen = await engine.read(readUnseen(trial))
        const watchedBefore = await watch(engine)
        let after = before
        for (const step of trial.steps) {
          after = (await take(engine, step)).data
        }
        const watchedAfter = await watch(engine)
        const own = await worseInItsSkill(engine, phase, trial, before.stats.phase.mainSocketGroup)
        const watched =
          watchedBefore && watchedAfter && own
            ? { before: watchedBefore, after: watchedAfter }
            : null
        return { before, after, unseen, watched, own: own ?? [] }
      }),
    read: (savedXml, xml, phase) =>
      borrow(savedXml, async (engine) => {
        await engine.loadBuild(xml)
        return (await engine.selectPhase(phase)).data
      }),
    readWatched: (savedXml, xml, phase) =>
      borrow(savedXml, async (engine) => {
        await engine.loadBuild(xml)
        const reading = (await engine.selectPhase(phase)).data
        return { reading, watched: await watch(engine) }
      })
  }
}
