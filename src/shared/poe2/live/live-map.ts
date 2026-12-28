/** How a map of the endgame went. Null is what the app cannot tell. */
export type LiveMap = {
  /** Of the area. */
  readonly level: number
  /** Whole ones, inside of it, with every return to it by the portal. */
  readonly minutes: number | null
  readonly deaths: number | null
}
