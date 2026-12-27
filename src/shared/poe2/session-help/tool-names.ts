/** What the AI may do with the app's item filter: hide more or less, and change the version of the
 *  NeverSink filter under it. Never write a line of it. */
export const FILTER_TOOLS = ['set_loot_filter', 'neversink_filter'] as const
export type FilterTool = (typeof FILTER_TOOLS)[number]
