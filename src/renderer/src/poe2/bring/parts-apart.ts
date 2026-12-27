import type { Poe2KeptBuild } from '../../../../shared/poe2/build'

/** Both are known, and not the same. */
export const differ = (one: string | null, other: string | null): boolean =>
  Boolean(one && other && one !== other)

/** The kept builds that look like phases of one guide, each brought by itself; the one in use first. */
export function apartOf(kept: readonly Poe2KeptBuild[]): readonly Poe2KeptBuild[] {
  const alone = kept.filter(({ isPlanner, parts }) => isPlanner && parts.length < 2)
  for (const first of alone) {
    const site = (one: Poe2KeptBuild): string =>
      one.origin.kind === 'guide' ? one.origin.from : ''
    const together = alone.filter(
      (one) =>
        !differ(one.className, first.className) &&
        !differ(one.ascendancy, first.ascendancy) &&
        !differ(one.guide, first.guide) &&
        site(one) === site(first)
    )
    // One of them ends early: whole builds beside each other are only two builds.
    if (together.length > 1 && together.some(({ reach }) => reach !== null)) {
      return together
    }
  }
  return []
}
