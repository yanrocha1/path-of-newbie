import type { Poe2BroughtBuild, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { useKeptBuilds } from '../build/kept-builds'
import { useBring } from './bring-state'
import { differ } from './parts-apart'

/** Which kept build these are phases of: the one of the same page, or perhaps the one in use. */
export function targetOf(parts: readonly Poe2BroughtBuild[]): {
  readonly build: Poe2KeptBuild
  readonly isSure: boolean
  /** The person may still want it: another guide goes on from where theirs ends. */
  readonly isOtherGuide: boolean
} | null {
  const { into } = useBring.getState()
  const kept = useKeptBuilds.getState().kept.filter(({ isPlanner }) => isPlanner)
  const guide = parts.find((one) => one.guide)?.guide ?? ''
  const isOther = (build: Poe2KeptBuild): boolean =>
    differ(build.className, parts.find((one) => one.className)?.className ?? null)
  const asked = kept.find(({ id }) => id === into)
  if (asked) {
    const isOtherGuide = differ(asked.guide, guide)
    return isOther(asked) ? null : { build: asked, isSure: !isOtherGuide, isOtherGuide }
  }
  const same = kept.find((one) => guide !== '' && one.guide === guide && !isOther(one))
  if (same) {
    return { build: same, isSure: true, isOtherGuide: false }
  }
  const current = kept.find((one) => one.current)
  if (!current || isOther(current)) {
    return null
  }
  const isOtherGuide = differ(current.guide, guide)
  const ascendancy = parts.find((one) => one.ascendancy)?.ascendancy ?? null
  if (isOtherGuide && differ(current.ascendancy, ascendancy)) {
    return null
  }
  // A build that goes to the end lacks nothing of another guide.
  return current.reach !== null || (current.parts.length > 1 && !isOtherGuide)
    ? { build: current, isSure: false, isOtherGuide }
    : null
}
