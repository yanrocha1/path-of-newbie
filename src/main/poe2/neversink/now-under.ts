import type { BaseList } from '../session-help/base-list'
import type { Now } from './about'
import { ownBlocksIn } from './own-blocks'
import { isLevel } from './source'
import { neverSinkIn, placeInName } from './whole-filter'

/** What a filter is, by its own words. */
export async function nowOf(under: {
  readonly base: string
  readonly name: string
  readonly text: string | null
  /** The one the kept levels are of. */
  readonly version: string | null
  readonly bases: () => Promise<BaseList>
}): Promise<Now> {
  const { base, name, text, version } = under
  const said = text === null ? null : neverSinkIn(text, name)
  const own =
    text !== null && said && !isLevel(base) ? ownBlocksIn(text, '', await under.bases()) : null
  return {
    under: { base, version: isLevel(base) ? version : (said?.version ?? null), label: name },
    text,
    isTheirs: said !== null || isLevel(base),
    // Who hides nothing goes on with the one that hides the least.
    place: said?.place ?? placeInName(name)?.place ?? Number(/\/(\d)$/.exec(base)?.[1] ?? 0),
    hasOwnBlocks:
      own !== null && (own.sure.length > 0 || own.left.some(({ why }) => why === 'no-place'))
  }
}
