import type { PobEngineService } from '../engine/pob-engine-service'
import { dressedAs } from './dress-engine'
import type { OwnForCopied } from './own-copied'

/** The person as they are now goes into the open engine before they copy the next item: bringing them
 *  is what takes long, never the item. */
export function readyForCopied(
  service: Pick<PobEngineService, 'prepareAs'>,
  own: () => Promise<OwnForCopied | null>
): () => void {
  return () => {
    own()
      .then((has) => (has && has.pieces.length > 0 ? service.prepareAs(dressedAs(has)) : undefined))
      .catch((error: NodeJS.ErrnoException) =>
        console.error('[poe2] the engine was not made ready for the next item', error.code)
      )
  }
}

const BETWEEN_CLICKS_MS = 600

/** Several points clicked one after the other are one other person, not one each. */
export function onceQuiet(run: () => void): () => void {
  let waiting: NodeJS.Timeout | undefined
  return () => {
    clearTimeout(waiting)
    waiting = setTimeout(run, BETWEEN_CLICKS_MS)
    waiting.unref()
  }
}
