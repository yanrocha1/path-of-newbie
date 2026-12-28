/** The site names the league in the address; it changes with each league launch. */
export const CURRENT_TRADE_LEAGUE = 'Conquerors of Wraeclast'

/** Windows refuses to open longer addresses. */
export const MOST_LINK_CHARS = 2081

type Range = { readonly min?: number; readonly max?: number }
type Filters<T> = { readonly filters: Readonly<Record<string, T>> }

export type TradeStatFilter = {
  readonly id: string
  /** Absent for a line without a number: it is there or not. */
  readonly value?: Range
}
export type TradeStatWeight = { readonly id: string; readonly value: { readonly weight: number } }

export type TradeStatGroup =
  | { readonly type: 'and' | 'not'; readonly filters: readonly TradeStatFilter[] }
  | {
      readonly type: 'count'
      readonly value: { readonly min: number }
      readonly filters: readonly TradeStatFilter[]
    }
  | {
      /** The site multiplies each roll by its weight and asks the sum to reach `min`. */
      readonly type: 'weight'
      readonly value: { readonly min: number }
      readonly filters: readonly TradeStatWeight[]
    }

export type TradeQuery = {
  /** `securable` is only what is bought at once, and all that the app asks for. `available` also has who
   *  has to be met, and is only in what older versions kept. */
  readonly status: { readonly option: 'securable' | 'available' }
  /** One exact unique, which also needs its base in `type`. */
  readonly name?: string
  /** One exact base. */
  readonly type?: string
  readonly stats: readonly TradeStatGroup[]
  readonly filters: {
    readonly type_filters: Filters<{ readonly option: string } | Range>
    readonly req_filters?: Filters<Range>
    readonly equipment_filters?: Filters<Range>
    readonly misc_filters?: Filters<{ readonly option: string } | Range>
    /** What a waystone shows above its lines. */
    readonly map_filters?: Filters<Range>
    readonly trade_filters?: Filters<
      { readonly option: string } | { readonly input: string } | Range
    >
  }
}

async function gzip(text: string): Promise<Uint8Array> {
  const packed = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(packed).arrayBuffer())
}

/** The site opens a group of limits turned off unless the search says that it is on. The type of
 *  item is always on. */
function withLimitsOn({ filters, ...query }: TradeQuery): object {
  const { type_filters, ...limits } = filters
  const on = Object.entries(limits).map(([name, group]) => [name, { ...group, disabled: false }])
  return { ...query, filters: { type_filters, ...Object.fromEntries(on) } }
}

/** The official search page with every field already filled. Only the person opens it: building the
 *  link asks the site nothing. */
export async function tradeLink(
  query: TradeQuery,
  league: string = CURRENT_TRADE_LEAGUE
): Promise<string> {
  // The address drops a dot segment, so the page would no longer be the trade search.
  if (['', '.', '..'].includes(league.trim())) {
    throw new Error('A trade link needs a league name')
  }
  const bytes = await gzip(JSON.stringify(withLimitsOn(query)))
  const base64 = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
  const packed = base64.replaceAll('+', '-').replaceAll('/', '_')
  const link = `https://pathofexile2.com/trade/search/poe2/${encodeURIComponent(league.trim())}/${packed}`
  if (link.length > MOST_LINK_CHARS) {
    throw new Error('The trade search does not fit in a link')
  }
  return link
}
