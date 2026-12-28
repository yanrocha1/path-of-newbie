import type { TradeQuery, TradeStatGroup } from './trade-link'
import type { ValueSearch } from './value-search'

export const USES_LEFT = 'pseudo.pseudo_number_of_uses_remaining'
/** The app could not see the site take these. Without one of them the item is still compared, only worse. */
const CAN_DO_WITHOUT: readonly string[] = [
  'mirrored',
  'sanctified',
  'gem_sockets',
  'identified',
  'area_level',
  USES_LEFT
]
/** Without it, a gem would be compared with those of any level. */
const CANNOT_DO_WITHOUT: readonly string[] = ['gem_level']

/** What a tablet does to a map, which also counts how many are left. */
const TABLET_MOD = /^implicit\./

const isOf = ({ filters }: TradeStatGroup, refused: ReadonlySet<string>): boolean =>
  filters.some(({ id }) => refused.has(id))
const namesIn = ({ stats, filters }: TradeQuery): readonly string[] => [
  ...Object.keys(filters.misc_filters?.filters ?? {}),
  ...stats.flatMap((group) => group.filters.map(({ id }) => id))
]

/** Which filters to do without from now on, when the site calls a search wrong: first those it can be made
 *  without. Empty when none of them is in it. */
export function toDoWithout(query: TradeQuery): readonly string[] {
  const names = namesIn(query)
  const some = [
    ...CAN_DO_WITHOUT.filter((one) => names.includes(one)),
    ...names.filter((name) => TABLET_MOD.test(name))
  ]
  return some.length > 0 ? some : CANNOT_DO_WITHOUT.filter((one) => names.includes(one))
}

function without(query: TradeQuery, refused: ReadonlySet<string>): TradeQuery {
  const { misc_filters: misc } = query.filters
  const left = Object.entries(misc?.filters ?? {}).filter(([name]) => !refused.has(name))
  return {
    ...query,
    stats: query.stats.filter((group) => !isOf(group, refused)),
    filters: {
      ...query.filters,
      ...(misc && { misc_filters: { filters: Object.fromEntries(left) } })
    }
  }
}

/** The same search without what the site refused, and then never to be trusted. Null when nothing true
 *  could be said without it. */
export function withoutRefused(
  search: ValueSearch,
  refused: ReadonlySet<string>
): ValueSearch | null {
  const gone = namesIn(search.query).filter((name) => refused.has(name))
  if (gone.length === 0) {
    return search
  }
  const { query, closer } = search
  if (
    gone.some((name) => CANNOT_DO_WITHOUT.includes(name)) ||
    // Any other thing for sale would answer for it.
    (!query.type && gone.some((name) => TABLET_MOD.test(name)))
  ) {
    return null
  }
  return {
    ...search,
    blind: true,
    query: without(query, refused),
    ...(closer && {
      closer: {
        ...closer,
        looser: without(closer.looser, refused),
        tighter: without(closer.tighter, refused)
      }
    })
  }
}
