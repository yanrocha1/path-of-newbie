import type { Line, Say } from './bring-state'

/** The guide opened again, or did not: what was said of it before no longer holds. */
const ANEW: ReadonlySet<Say['key'] | undefined> = new Set<Say['key']>([
  'bringHere',
  'bringOutside',
  'bringOffline'
])

/** What the app has to say now: all since the person last did something. */
export function saidNow(lines: readonly Line[]): readonly Say[] {
  const last = lines.findLastIndex(({ who }) => who === 'me')
  const anew = lines.findLastIndex((line) => line.who === 'app' && ANEW.has(line.says[0]?.key))
  const says = lines
    .slice(Math.max(last + 1, anew, 0))
    .flatMap((line) => (line.who === 'app' ? line.says : []))
  // Two links in a row may have the same answer.
  return says.filter(({ key }, at) => says.findLastIndex((one) => one.key === key) === at)
}
