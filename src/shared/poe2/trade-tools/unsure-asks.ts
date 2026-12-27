/** What the app asks of the trade site without having seen it work: names known only by heart, each with
 *  the words the AI hears. config/scripts/poe2/conferir-trade.ts tries them; one that the site took there
 *  leaves this list. */
export const UNSURE_ASKS = {
  /** Path of Building calls it only a flask. */
  charm: 'the kind "charm"',
  relic: 'the kind "relic"',
  logbook: 'the kind "logbook"',
  /** Its number is on the site's own list, and was never seen in a search. */
  tablet: 'what the tablet adds to maps and its uses left',
  tabletName: 'the name of the tablet',
  gemLevel: 'the level of the gem',
  gemSockets: 'the sockets of the gem',
  /** Read on the site's own page, and never seen in a search. */
  waystoneNumbers: 'the numbers a waystone shows above its lines',
  /** The names with "|" on the site's list. */
  choice: 'the line of a timeless jewel, or that allocates a passive'
} as const
export type UnsureAsk = keyof typeof UNSURE_ASKS

export const UNSURE_CATEGORIES = {
  charm: 'flask',
  relic: 'sanctum.relic',
  logbook: 'map.logbook'
} as const

/** Seen working: it finds waystones of any tier. */
export const WAYSTONE_CATEGORY = 'map.waystone'

/** The page where currency is exchanged. It opens empty: how to fill it in is not known. */
export const exchangeLink = (league: string): string =>
  `https://www.pathofexile.com/trade2/exchange/poe2/${encodeURIComponent(league.trim())}`

export const sayUnsure = (asks: Iterable<UnsureAsk>): string =>
  [...asks].map((one) => UNSURE_ASKS[one]).join('; ')
