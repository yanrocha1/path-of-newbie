import { useMemo } from 'react'
import { useCalculated } from '../build/calculated'
import { useCheckNotices } from '../check-up/use-check-notices'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { useOwnMeasuring } from '../live/own-numbers-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { useIsOther } from '../live/played'
import { buildWeakPoints, isAllKnown, ownWeakPoints, type WeakPoint } from './fallen-points'

export type WeakPoints = {
  readonly points: readonly WeakPoint[]
  /** Whose they are; null while no number can tell. */
  readonly of: 'person' | 'build' | null
  readonly isMeasuring: boolean
}

/** What protects the character least now: by their own pieces when the app knows them all, or by the
 *  build they follow. */
export function useWeakPoints(): WeakPoints {
  const texts = useText()
  const { numbers, isMeasuring } = useOwnMeasuring()
  const pieces = useOwnPieces((state) => state.pieces)
  const level = useLive(({ state }) => state?.character?.level ?? null)
  const stats = useCalculated((state) => state.stats)
  const notices = useCheckNotices()
  const isOther = useIsOther()
  return useMemo(() => {
    if (numbers?.status === 'calculated' && level !== null && isAllKnown(numbers, pieces)) {
      const aim = stats && {
        level: stats.phase.level,
        life: stats.resources.life,
        shield: stats.resources.energyShield
      }
      return { points: ownWeakPoints(texts, numbers, level, aim), of: 'person', isMeasuring }
    }
    // The build on the screens may be of another character.
    return notices && !isOther
      ? { points: buildWeakPoints(notices), of: 'build', isMeasuring }
      : { points: [], of: null, isMeasuring }
  }, [texts, numbers, isMeasuring, pieces, level, stats, notices, isOther])
}
