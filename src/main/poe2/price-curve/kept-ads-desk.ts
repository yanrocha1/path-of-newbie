import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  adsToKeep,
  bothValues,
  curveValue,
  keptWith,
  liveValue,
  pointOf,
  readKeptAds,
  ruledOfItem,
  starterPoints,
  writtenAds,
  type BothValues,
  type CurveValue,
  type KeptAd,
  type NoCurveValue,
  type Unruled
} from '../../../shared/poe2/price-curve'
import type { Listed, ListedRange } from '../../../shared/poe2/trade'
import { linesOfItem } from '../../../shared/poe2/trade/copied-lines'
import { putInPlace, readTextPatiently, whileHeld } from '../saved-data/held-files'

const FILE = 'poe2-seen-ads.json'

type CurveSays = CurveValue | NoCurveValue | { readonly is: 'unknown'; readonly why: Unruled }

/** The ads that were already read for what the person copied, kept only on this computer, and what they say
 *  of the next copy. It asks the trade site nothing. */
export function createKeptAdsDesk(outside: {
  readonly folder: () => string
  readonly league: string
  readonly now: () => number
  /** What one of a currency is worth in exalted now. */
  readonly inExalted: (currency: string) => number | null
}) {
  const { folder, league, now, inExalted } = outside
  const path = (): string => join(folder(), FILE)
  let kept: Promise<readonly KeptAd[]> | null = null
  let last: Promise<unknown> = Promise.resolve()

  /** Missing or damaged it starts again: it is only what was seen for sale. */
  const all = (): Promise<readonly KeptAd[]> =>
    (kept ??= readTextPatiently(path()).then(
      (text) => {
        try {
          return readKeptAds(JSON.parse(text), league, now())
        } catch {
          return []
        }
      },
      () => []
    ))

  const inTurn = (change: () => Promise<void>): Promise<void> => {
    const turn = last.then(change)
    last = turn.catch(() => {})
    return turn
  }

  async function curveOf(text: string): Promise<CurveSays | null> {
    const item = linesOfItem(text)
    if (item?.rarity !== 'Rare' || item.unidentified || item.mirrored) {
      return null
    }
    const ruled = ruledOfItem(item)
    if (typeof ruled === 'string') {
      return { is: 'unknown', why: ruled }
    }
    const seen = (await all()).flatMap((ad) => pointOf(ad) ?? [])
    return curveValue([...starterPoints(league, now()), ...seen], ruled, now())
  }

  const both = (curve: CurveSays | null, live: ReturnType<typeof liveValue>): BothValues | null => {
    const known = curve?.is === 'value' ? curve : ({ is: 'unknown', why: 'not-covered' } as const)
    return bothValues(known, live, inExalted('divine') ?? 0)
  }

  return {
    /** With one answer of the site to a copied item, whole as it came. Never fails: the copy goes on. */
    keep: (raw: unknown): Promise<void> => {
      const at = now()
      return inTurn(async () => {
        const seen = adsToKeep(raw, at, inExalted)
        if (seen.length === 0) {
          return
        }
        const next = keptWith(await all(), seen, at)
        await writeFile(`${path()}.tmp`, writtenAds(next, league))
        await putInPlace(`${path()}.tmp`, path())
        kept = Promise.resolve(next)
      }).catch((error: unknown) => {
        console.error('[poe2] the ads already seen were not kept', error)
      })
    },
    /** What the ads around say, in divine, or why nobody knows. Null for what has no curve at all. */
    curveOf,
    /** The value of the first moment, in exalted, before the site answers. */
    first: async (text: string): Promise<BothValues | null> => both(await curveOf(text), null),
    /** The same with what the search just said. */
    together: async (
      text: string,
      range: Pick<ListedRange, 'low' | 'high' | 'currency' | 'trust' | 'atLeast'>,
      listed: readonly Listed[]
    ): Promise<BothValues | null> =>
      both(await curveOf(text), liveValue(range, listed, inExalted, now())),
    /** Fails when they may still be on the disk: whoever pressed the button is told so. */
    erase: (): Promise<void> =>
      inTurn(async () => {
        kept = Promise.resolve([])
        await Promise.all(
          [path(), `${path()}.tmp`].map((file) => whileHeld(() => rm(file, { force: true })))
        )
      })
  }
}

export type KeptAdsDesk = ReturnType<typeof createKeptAdsDesk>
