import type { TradeQuery, TradeStats, UniqueRolls } from '../../../shared/poe2/trade'
import {
  wantedSearch,
  type NamesInEnglish,
  type StatTexts,
  type UnsureAsk,
  type WantedItem,
  type WantedSearch
} from '../../../shared/poe2/trade-tools'
import type { ItemPrice } from '../../../shared/poe2/prices'

export type Search = Extract<WantedSearch, { readonly query: TradeQuery }>

export type HeaderFilters = { readonly isRefused: () => boolean; readonly refuse: () => void }

/** Makes the search of what was asked, and remembers what the site did not take and what it was seen
 *  taking, until the app is closed. */
export function createWantedSearches(outside: {
  readonly stats: () => Promise<TradeStats>
  readonly texts: () => Promise<StatTexts>
  readonly uniques: () => Promise<UniqueRolls>
  readonly inExalted: (currency: string) => number | null
  readonly ofPile?: (name: string) => ItemPrice | null
  readonly inEnglish?: () => Promise<NamesInEnglish>
}) {
  const notTaken = new Set<UnsureAsk>()
  const taken = new Set<UnsureAsk>()
  const doubtOf = ({ unsure }: Search): readonly UnsureAsk[] =>
    unsure.filter((one) => !taken.has(one))

  return {
    /** In English first: only when something was not understood are the names in Portuguese read. */
    async searchFor(wanted: WantedItem): Promise<WantedSearch> {
      const [stats, texts, uniques] = await Promise.all([
        outside.stats(),
        outside.texts(),
        outside.uniques()
      ])
      const known = {
        stats,
        texts,
        uniques,
        inExalted: outside.inExalted,
        isPile: (name: string) => outside.ofPile?.(name) != null,
        refused: notTaken
      }
      const search = wantedSearch(wanted, known)
      const inEnglish = 'wrong' in search ? await outside.inEnglish?.().catch(() => null) : null
      return inEnglish ? wantedSearch(wanted, { ...known, inEnglish }) : search
    },
    doubtOf,
    /** What was never seen working is left out from now on. */
    blame(search: Search): readonly UnsureAsk[] {
      const blamed = doubtOf(search)
      blamed.forEach((one) => notTaken.add(one))
      return blamed
    },
    /** The same for the search of what is as good, which asks for them by itself. */
    ofHeader: {
      isRefused: () => notTaken.has('waystoneNumbers'),
      refuse: () => void (taken.has('waystoneNumbers') || notTaken.add('waystoneNumbers'))
    },
    took: (asked: readonly UnsureAsk[]): void => asked.forEach((one) => taken.add(one))
  }
}
