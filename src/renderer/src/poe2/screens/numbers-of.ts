import { useMemo } from 'react'
import type { WeaponSet } from '../../../../shared/poe2/live'
import type { GearOf } from '../../../../shared/poe2/windows/playing-gear'
import { numberFacts, shownDamageOf, shownDamageSkill, shownNumbers } from '../build/calculated'
import { moreNumbers } from '../build/more-numbers'
import { useCalculatedWith } from '../build/other-weapons'
import { useShownCharacter, type ShownCharacter } from '../build/shown-character'
import { weaponsInstead } from '../build/weapons-counted'
import { useText } from '../i18n/use-text'
import { ownNumbersNote, unknownNote } from '../live/live-words'
import { useOwnMeasuring } from '../live/own-numbers-store'

export type NumbersOwner = Pick<
  ShownCharacter,
  | 'stats'
  | 'more'
  | 'damageOf'
  | 'damageSkill'
  | 'facts'
  | 'calculating'
  | 'withoutItems'
  | 'weaponsInstead'
>

export type NumbersOf = {
  /** Null when there are none to show: `note` says why. */
  readonly character: NumbersOwner | null
  readonly note: string | null
  /** The note says only what was counted, with no doubt in it. */
  readonly isCounted?: boolean
}

/** Whose the numbers are, and with which weapons. */
export type NumbersFrom = { readonly whose: GearOf; readonly weaponSet?: WeaponSet }

/** Life, resistances and the rest of the person or of the build, never one in the place of the other. */
export function useNumbersOf({ whose, weaponSet }: NumbersFrom): NumbersOf {
  const { t } = useText()
  const goal = useShownCharacter(weaponSet)
  const { isFailed, isShortOfMemory: isShort } = useCalculatedWith(weaponSet)
  const { numbers, isMeasuring, last = null } = useOwnMeasuring(whose === 'own', weaponSet)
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
        damageSkill: known ? shownDamageSkill(known.stats) : undefined,
        facts: known && numberFacts(known.stats),
        calculating: isMeasuring,
        withoutItems: false,
        weaponsInstead: weaponsInstead(known?.stats, weaponSet)
      },
      isCounted: isKnown && numbers.progress !== 'unknown',
      note: !known
        ? null
        : isKnown
          ? ownNumbersNote({ t }, known)
          : isMeasuring
            ? unknownNote({ t }, known.progress)
            : t('numbersNotUpdated')
    }
  }, [whose, goal, isFailed, isShort, numbers, isMeasuring, last, weaponSet, t])
}

/** What a number is of, for a change of owner or of weapons not to look like a gain. */
export const numberOf = ({ whose, weaponSet }: NumbersFrom): string =>
  `${whose} ${weaponSet ?? 'in hand'}`
