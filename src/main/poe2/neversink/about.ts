import { SIMPLE_BASE } from '../../../shared/poe2/session-help'
import type { BaseList } from '../session-help/base-list'
import type { FilterFolder } from '../session-help/filter-folder'
import { movedTiers, type Moved } from './moved-tiers'
import type { Under } from './shelf'
import { isLevel, type NeverSinkSource } from './source'
import { neverSinkIn } from './whole-filter'

/** What is under the app's filter. */
export type Now = {
  readonly under: Under
  readonly text: string | null
  /** Of NeverSink's, or made from it. */
  readonly isTheirs: boolean
  readonly place: number
  readonly hasOwnBlocks: boolean
}

type Tiers = { readonly from: string; readonly to: string; readonly all: readonly Moved[] }
export type AboutNeverSink = {
  readonly using: string | null
  readonly label: string
  readonly newest: string | null
  readonly offer: string | null
  readonly before: string | null
  readonly hasOwnBlocks: boolean
  /** From what is used to the last one or, on the last one, from the one before. Null when one of the
   *  two is not NeverSink's or could not be read. */
  readonly moved: Tiers | null
}

/** The files of the last version come for the difference, and change nothing. */
export async function aboutNeverSink(of: {
  readonly source: NeverSinkSource
  readonly files: FilterFolder
  readonly bases: () => Promise<BaseList>
  readonly get: (version: string) => Promise<boolean>
  readonly now: Now
  readonly offer: string | null
}): Promise<AboutNeverSink> {
  const { source, files, offer } = of
  const { newest, before } = source.memory()
  const { under, place, text, isTheirs, hasOwnBlocks } = of.now
  const rawOf = async (one: Under): Promise<string | null> =>
    isLevel(one.base)
      ? one.version && source.raw(one.version, Number(one.base.at(-1)))
      : one.base === SIMPLE_BASE
        ? null
        : files.read(one.base)
  const nameOf = ({ version, label }: Under): string => version ?? label
  async function movedNow(): Promise<Tiers | null> {
    const mine = isTheirs ? (isLevel(under.base) ? await rawOf(under) : text) : null
    if (!mine) {
      return null
    }
    if (offer) {
      const later = (await of.get(offer)) ? await source.raw(offer, place) : null
      return later === null
        ? null
        : { from: nameOf(under), to: offer, all: movedTiers(mine, later, await of.bases()) }
    }
    const earlier = before && (await rawOf(before))
    return !before || !earlier || neverSinkIn(earlier) === null
      ? null
      : {
          from: nameOf(before),
          to: nameOf(under),
          all: movedTiers(earlier, mine, await of.bases())
        }
  }
  return {
    using: under.version,
    label: under.label,
    newest,
    offer,
    before: before && (before.label || before.base),
    hasOwnBlocks,
    moved: await movedNow()
  }
}
