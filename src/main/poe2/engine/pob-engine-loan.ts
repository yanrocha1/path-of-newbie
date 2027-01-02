import type { Poe2EngineUnavailableReason, Poe2PhaseSelection } from '../../../shared/poe2/engine'
import type { PobEngineController } from './pob-engine-controller'
import { mapErrorToReason } from './pob-engine-guard'

/** Works with the saved build's own text: whoever borrows checks it is the one it thinks. */
export type EngineLoan<T> = (engine: PobEngineController, xml: string) => Promise<T>

/** A loan that others may go before. It ends with `GAVE_WAY` when it `isAwaited`, and begins again. */
export type PatientLoan<T> = (
  engine: PobEngineController,
  xml: string,
  isAwaited: () => boolean
) => Promise<T | typeof GAVE_WAY>
export const GAVE_WAY = Symbol('gave way')

class GaveWayError extends Error {}
export const isGivingWay = (error: unknown): boolean => error instanceof GaveWayError

type PatientEngine = Pick<PobEngineController, 'loadBuild' | 'selectPhase' | 'read'>

/** A loan that gives way between one request and the next, and not only where it remembers to look. */
export const patiently =
  <T>(work: (engine: PatientEngine, xml: string) => Promise<T>): PatientLoan<T> =>
  async (engine, xml, isAwaited) => {
    const unlessAwaited = <R>(ask: () => Promise<R>): Promise<R> =>
      isAwaited() ? Promise.reject(new GaveWayError()) : ask()
    try {
      return await work(
        {
          loadBuild: (...asked) => unlessAwaited(() => engine.loadBuild(...asked)),
          selectPhase: (...asked) => unlessAwaited(() => engine.selectPhase(...asked)),
          read: (reading) =>
            engine.read((send) => reading((body) => unlessAwaited(() => send(body))))
        },
        xml
      )
    } catch (error) {
      if (isGivingWay(error)) {
        return GAVE_WAY
      }
      throw error
    }
  }

/** Of what the person is still looking at: it may begin sooner than the rest of what can wait. */
export type Patience = {
  /** When the person had the answer it comes after. */
  readonly since: number
  /** They copy one item after the other: another one is about to come. */
  readonly isInARow: boolean
  /** Nobody wants it any more: it no longer waits for its turn. */
  readonly signal: AbortSignal
}

/** The person as they are now, on their build. `key` changes whenever `dress` would do another thing,
 *  and what it found is kept while nothing else is loaded. */
export type DressedBuild<D> = {
  readonly key: string
  /** Changes whenever `open` would load another thing. While it does not, `dress` alone goes from one
   *  person to another: it undoes what the one before had put on. */
  readonly base: string
  readonly phase: Poe2PhaseSelection
  readonly open: (engine: PobEngineController, xml: string) => Promise<unknown>
  /** With `isAwaited` it stops half way as soon as somebody waits, for who then gives way. */
  readonly dress: (engine: PobEngineController, isAwaited?: () => boolean) => Promise<D>
  /** Without it the question has no answer. */
  readonly serves?: (found: D) => boolean
}

export type LentEngine<T> = T | { readonly reason: Poe2EngineUnavailableReason }

export async function lendEngine<T>(
  engine: PobEngineController,
  xml: string,
  loan: EngineLoan<T>
): Promise<LentEngine<T>> {
  try {
    return await loan(engine, xml)
  } catch (error) {
    return { reason: mapErrorToReason(error) }
  }
}
