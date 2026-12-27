import { sayUnsure, WAYSTONE_NOT_LINES, type UnsureAsk } from '../../../shared/poe2/trade-tools'
import type { Search } from './wanted-searches'

/** What the search does not say, so that the AI does. `onlyIn` is a coin without a rate today. */
export const toldMissing = (leftOut: readonly UnsureAsk[], onlyIn: string | null): string =>
  [
    leftOut.length > 0
      ? `The site did not take ${sayUnsure(leftOut)}, so that was not asked for: check it in each and tell the player. `
      : '',
    onlyIn === null
      ? ''
      : `The app does not know what ${onlyIn} is worth today, so this has only what is priced in it: tell the player that others may cost less. `
  ].join('')

/** When nothing came, all that may be the reason. */
export function toldNothing(
  { query, sought }: Search,
  doubt: readonly UnsureAsk[],
  start: string
): string {
  const hasLines = query.stats.some(({ type, filters }) => type !== 'not' && filters.length > 0)
  return [
    `${start} `,
    doubt.length > 0
      ? `The app never saw the site take ${sayUnsure(doubt)}, so this is not certain: say so. `
      : '',
    sought.of === 'waystone' && hasLines ? WAYSTONE_NOT_LINES : '',
    'Ask for less once: fewer lines, lower values, or a higher price. If that finds nothing either, tell the player.'
  ].join('')
}
