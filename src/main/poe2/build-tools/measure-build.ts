import { BoundedMap } from '../../../shared/collections/bounded-map'
import type { Poe2Build } from '../../../shared/poe2/build'
import { otherMainPlace } from '../../../shared/poe2/build/main-gem'
import type { Poe2CalculatedStats, Poe2EngineUnavailableReason } from '../../../shared/poe2/engine'
import { buildCheckUp } from '../engine/pob-engine-check-up'
import type { PobEngineController } from '../engine/pob-engine-controller'
import { mapErrorToReason } from '../engine/pob-engine-guard'
import { GAVE_WAY } from '../engine/pob-engine-loan'
import type { PobEngineService } from '../engine/pob-engine-service'
import { defaultPhaseFromBuild } from '../engine/pob-engine-summary-sync'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { swapRefusal } from '../swap/swap-engine'

export type MeasuredBuild = {
  readonly stats: Poe2CalculatedStats
  /** What the elemental resistances lose, and whether chaos damage does nothing to it. */
  readonly penalty: number | null
  readonly chaosImmune: boolean
  /** The places with something the engine knows. */
  readonly worn: ReadonlySet<string>
  readonly emptyRunes: readonly { readonly slot: string; readonly count: number }[]
}

/** `index`: its place among the gems of its skill; `last`: how many those are. */
export type SupportToCheck = {
  readonly group: number
  readonly index: number
  readonly last: number
  readonly gemId: string
}

export type Failed = { readonly reason: Poe2EngineUnavailableReason | 'out-of-time' }
type LendingEngine = Pick<PobEngineService, 'borrowAside'> &
  Partial<Pick<PobEngineService, 'asPlayed'>>

/** The last ones measured: asked again after a copied item took its turn, the AI goes on from there. */
const MOST_KEPT = 40

/** Since when an answer is awaited says nothing here: only a copied item is waited for. */
const patience = (signal: AbortSignal) => ({ since: -Infinity, isInARow: false, signal })

/** Reads whole builds in the app's one engine. Whoever copies an item goes first: it waits for the load
 *  under way at most, and then this begins again. */
export function buildMeasurer(service: LendingEngine) {
  const kept = new BoundedMap<string, MeasuredBuild>({ maxEntries: MOST_KEPT })

  async function lent<T>(
    signal: AbortSignal,
    work: (engine: PobEngineController, mayGoOn: () => boolean) => Promise<T | typeof GAVE_WAY>
  ): Promise<T | Failed> {
    try {
      const found = await service.borrowAside<{ readonly done: T } | null>(
        async (engine, _saved, isAwaited) => {
          if (signal.aborted) {
            return null
          }
          const done = await work(engine, () => !signal.aborted && !isAwaited())
          return done !== GAVE_WAY ? { done } : signal.aborted ? null : GAVE_WAY
        },
        patience(signal),
        false
      )
      return found === null ? { reason: 'out-of-time' } : 'reason' in found ? found : found.done
    } catch (error) {
      // Waiting for its turn ends with an error of its own when the time is over.
      return { reason: signal.aborted ? 'out-of-time' : mapErrorToReason(error) }
    }
  }

  async function measure(
    { xml, build }: { readonly xml: string; readonly build: Poe2Build },
    signal: AbortSignal,
    /** The place, in the engine's own list, of the skill to take as the main one. */
    mainGroup = otherMainPlace(build)
  ): Promise<MeasuredBuild | Failed> {
    const key = `${fingerprintXml(service.asPlayed?.(xml) ?? xml)} ${mainGroup ?? ''}`
    const known = kept.get(key)
    if (known) {
      return known
    }
    const read = () =>
      lent<MeasuredBuild & { readonly isWhole: boolean }>(signal, async (engine, mayGoOn) => {
        await engine.loadBuild(xml)
        if (!mayGoOn()) {
          return GAVE_WAY
        }
        // The load finds the main skill of the file and follows it. Its number in the file is another
        // skill once the engine took out or put in those that items and points grant.
        const { mainSocketGroup: _, ...phase } = defaultPhaseFromBuild(build)
        const { stats, equipped } = (
          await engine.selectPhase(
            mainGroup === undefined ? phase : { ...phase, mainSocketGroup: mainGroup }
          )
        ).data
        if (!mayGoOn()) {
          return GAVE_WAY
        }
        // Without it the numbers still stand; only what they count is not told.
        const facts = await engine.read(buildCheckUp).then(
          (read) => read?.facts ?? null,
          (error: unknown) => {
            console.error('[poe2] what a build counts was not read', error)
            return null
          }
        )
        return {
          stats,
          penalty: facts?.resistancePenalty ?? null,
          chaosImmune: facts?.chaosImmune ?? false,
          worn: new Set(Object.keys(equipped)),
          emptyRunes: facts?.emptyRunes ?? [],
          isWhole: facts !== null
        }
      })
    const first = await read()
    // Its process may have fallen half way: another one opens for the next request.
    const measured = 'reason' in first && first.reason === 'engine-error' ? await read() : first
    if (!('reason' in measured) && measured.isWhole) {
      kept.set(key, measured)
    }
    return measured
  }

  /** The supports the game would not accept where they were put: the engine reads a build with them
   *  and only leaves them out, without a word. */
  async function misfits(
    { xml, build }: { readonly xml: string; readonly build: Poe2Build },
    supports: readonly SupportToCheck[],
    signal: AbortSignal
  ): Promise<readonly SupportToCheck[] | Failed> {
    if (supports.length === 0) {
      return []
    }
    return lent<readonly SupportToCheck[]>(signal, async (engine, mayGoOn) => {
      await engine.loadBuild(xml)
      if (!mayGoOn()) {
        return GAVE_WAY
      }
      await engine.selectPhase(defaultPhaseFromBuild(build))
      const wrong: SupportToCheck[] = []
      for (const one of supports) {
        if (!mayGoOn()) {
          return GAVE_WAY
        }
        const { group, index, last, gemId } = one
        // Taken out and put back after the others, the engine says whether it goes there.
        await engine.swapSupport({ group, index })
        try {
          await engine.swapSupport({ group, index: last, gemId })
          await engine.undo()
        } catch (error) {
          if (swapRefusal(error) !== 'support-does-not-fit') {
            throw error
          }
          wrong.push(one)
        }
        await engine.undo()
      }
      return wrong
    })
  }

  return { measure, misfits }
}

export type BuildMeasurer = ReturnType<typeof buildMeasurer>
