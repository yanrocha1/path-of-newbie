import type { Poe2CalculatedStats } from '../../../shared/poe2/engine'
import type { PobEngineController } from '../engine/pob-engine-controller'
import { hasFallen, isRefusal } from '../engine/pob-engine-guard'

export type PutOn<S extends string> = {
  /** With the last of them on; null when none is. */
  readonly stats: Poe2CalculatedStats | null
  /** The places the engine could not read, left as they were. */
  readonly unread: readonly S[]
}

/** The pieces go on the build in the engine with the numbers worked out once: after each one, they took
 *  longer than all the rest. Null when `isAwaited` stopped it half way. */
export async function putOn<S extends string>(
  engine: Pick<PobEngineController, 'swapItem' | 'swapItems'>,
  pieces: readonly { readonly slot: S; readonly text: string }[],
  isAwaited: () => boolean = () => false
): Promise<PutOn<S> | null> {
  if (isAwaited()) {
    return null
  }
  if (pieces.length > 1) {
    try {
      const { stats, unread } = await engine.swapItems(
        pieces.map(({ slot, text }) => ({ slot, raw: text }))
      )
      const left = pieces.map(({ slot }) => slot).filter((slot) => unread.includes(slot))
      left.forEach((slot) => console.error('[poe2] a worn piece was not read', slot))
      return { stats, unread: left }
    } catch (error) {
      // Only one that answers is asked again: of another nobody knows what is open.
      if (!isRefusal(error)) {
        throw error
      }
      console.error('[poe2] the worn pieces go in one at a time', error)
    }
  }
  let stats: Poe2CalculatedStats | null = null
  const unread: S[] = []
  for (const { slot, text } of pieces) {
    if (isAwaited()) {
      return null
    }
    try {
      stats = (await engine.swapItem({ slot, raw: text })).data.stats
    } catch (error) {
      // What was already on them went with it: skipped, they would be left with nothing on.
      if (hasFallen(error)) {
        throw error
      }
      unread.push(slot)
      console.error('[poe2] a worn piece was not measured', slot, error)
    }
  }
  return { stats, unread }
}
