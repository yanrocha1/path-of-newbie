import { MAX_SUMMARY_CHARS } from './build-summary'

/** With the order of the gems of the Build tab. Never in the summary itself: the key of the build,
 *  which conversations are kept by, is made of it. */
export function withGemOrder(summary: string, gemOrder: object): string {
  const told = JSON.stringify({ ...(JSON.parse(summary) as object), gemOrder })
  return told.length > MAX_SUMMARY_CHARS ? summary : told
}
