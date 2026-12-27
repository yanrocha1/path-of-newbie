import { useMemo } from 'react'
import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import { shownDamageOf, shownNumbers, useCalculated } from '../build/calculated'
import { moreNumbers } from '../build/more-numbers'
import { useShownCharacter, type ShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { ownNumbersNote } from '../live/live-words'
import { useOwnMeasuring } from '../live/own-numbers-store'

export type NumbersOwner = Pick<
  ShownCharacter,
  'stats' | 'more' | 'damageOf' | 'calculating' | 'withoutItems'
>

export type NumbersOf = {
  /** Null when there are none to show: `note` says why. */
  readonly character: NumbersOwner | null
  readonly note: string | null
}

/** Life, resistances and the rest of the person or of the build, never one in the place of the other. */
export function useNumbersOf(whose: GearOf): NumbersOf {
  const { t } = useText()
  const goal = useShownCharacter()
  const isFailed = useCalculated((state) => state.isFailed)
  const isShort = useCalculated((state) => state.isShortOfMemory)
  const { numbers, isMeasuring, last = null } = useOwnMeasuring(whose === 'own')
  return useMemo(() => {
    if (whose === 'goal') {
      const isOld = isFailed && goal?.stats.life !== undefined
      return {
        character: goal,
        note: isOld ? t(isShort ? 'swapLowMemory' : 'numbersNotUpdated') : null
      }
    }
    const isKnown = numbers?.status === 'calculated'
    const known = isKnown ? numbers : last
    if (!known && !isMeasuring) {
      const why = !numbers
        ? 'numbersNeedGame'
        : numbers.status === 'not-calculated' && numbers.reason === 'no-pieces'
          ? 'liveNeedsPieces'
          : 'liveNotMeasured'
      return { character: null, note: t(why) }
    }
    return {
      character: {
        stats: known ? shownNumbers(known.stats) : {},
        more: known && moreNumbers(known.stats),
        damageOf: known ? shownDamageOf(known.stats) : 'player',
        calculating: isMeasuring,
        withoutItems: false
      },
      note: !known
        ? null
        : isKnown || isMeasuring
          ? ownNumbersNote({ t }, known)
          : t('numbersNotUpdated')
    }
  }, [whose, goal, isFailed, isShort, numbers, isMeasuring, last, t])
}
