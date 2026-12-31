import { ITEM_SLOTS, type ItemSlot, type StatId } from '../../../../shared/poe2/highlight-targets'
import { worthOf } from '../../../../shared/poe2/improve/gain-worth'
import {
  goalItemIn,
  isHandTaken,
  isSaidBare,
  ownPieceIn,
  stillToChange,
  type WeaponSet
} from '../../../../shared/poe2/live'
import { shownNumbers, useCalculated } from '../build/calculated'
import { useBuild } from '../build/current-build'
import { useGearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { momentOf } from '../build/kept-builds'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { useOwnMeasuring } from '../live/own-numbers-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { useIsOther, usePlayed } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useCanAskWishes, useWishesOf } from '../wishes/use-piece-wishes'
import { isUnmeasured, saidOf, standingOf, type Said, type Standing } from './improve-state'
import { gainWords, type GainWords } from './improve-words'

type Wish = {
  readonly lines: readonly string[]
  readonly instead: string | null
  readonly better: boolean
}
export type Candidate = {
  readonly slot: ItemSlot
  readonly own: ShownItem
  readonly goal: ShownItem
  readonly said: Said
  /** In the language of the person's game. */
  readonly wishes: readonly Wish[]
  /** Only what the engine measured. */
  readonly gain: GainWords | null
}

const HANDS: readonly ItemSlot[] = ['weapon', 'offhand']
const FIRST_UNKNOWN = -100
const NO_GAIN = -200

/** The pieces the build names and the app does not know, and whether the weapons out of the screen are
 *  still others. */
function useNamed(): { named: number; missing: readonly string[]; otherSet: WeaponSet | null } {
  const { t } = useText()
  const { weaponSet, hasSecond } = useGearView()
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  const bare = useOwnPieces(({ pieces }) => pieces.bare)
  const ownIn = useOwnItems(weaponSet)
  if (!build || !selection) {
    return { named: 0, missing: [], otherSet: null }
  }
  const other: WeaponSet = weaponSet === 1 ? 2 : 1
  const places = [
    ...ITEM_SLOTS.map((slot) => ({ slot, set: weaponSet })),
    ...(hasSecond ? HANDS.map((slot) => ({ slot, set: other })) : [])
  ].filter(({ slot, set }) => goalItemIn(build, selection, set, slot))
  const missing = places
    .filter(
      ({ slot, set }) =>
        !ownPieceIn(worn, set, slot) &&
        !isHandTaken(worn, set, slot) &&
        !isSaidBare(bare, set, slot)
    )
    .map(({ slot, set }) => {
      const place = ownIn(slot).slotName
      return hasSecond && HANDS.includes(slot) ? t('improveOfSet', { place, n: set }) : place
    })
  const others = hasSecond
    ? stillToChange(
        (slot) => (HANDS.includes(slot) ? ownPieceIn(worn, other, slot) : null),
        (slot) => (HANDS.includes(slot) ? goalItemIn(build, selection, other, slot) : null)
      )
    : null
  return { named: places.length, missing, otherSet: others && others.size > 0 ? other : null }
}

/** Whether the character in play is the one of the build on the screens. */
function useWhose(): 'of-the-build' | 'other' | 'unsure' | 'asked' {
  const isOther = useIsOther()
  const who = usePlayed()
  const moment = useBuild(({ build }) => build?.source.importedAt)
  const isReading = useLive(({ state }) => state?.isReading === true)
  const isUnsure = useOwnPieces(({ pieces }) => pieces.whose === 'unsure')
  const isAsked = who.is === 'which-build' || who.is === 'which-character'
  // Half way through the log each line may answer it.
  if (isAsked && !isReading) {
    return 'asked'
  }
  if (isOther) {
    return 'other'
  }
  return !isUnsure && 'build' in who && momentOf(who.build) === moment ? 'of-the-build' : 'unsure'
}

export type Candidates = {
  readonly all: readonly Candidate[]
  readonly standing: Standing
  /** How many the engine answered about, or gave up on. */
  readonly read: number
  /** Why what was read no longer counts; null while nothing was. */
  readonly before: 'level' | 'not-followed' | 'other' | null
  readonly missing: readonly string[]
  readonly otherSet: WeaponSet | null
}

/** Every worn piece the build would change, the one that gives the most first: by the engine's own
 *  measure, never by the AI's. Those without a gain are said to be so. */
export function useCandidates(): Candidates {
  const texts = useText()
  const words = useGameWords()
  const language = usePoe2Preferences((state) => state.language)
  const gear = useGearView()
  const inHand = useBuild(({ selection }) => selection?.weaponSet)
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  const canAsk = useCanAskWishes()
  const character = useWhose()
  const { named, missing, otherSet } = useNamed()
  const slots = ITEM_SLOTS.filter((slot) => gear.toChange.has(slot))
  // The engine measures with the weapons in hand, and would answer about the other ones.
  const isAsked = (slot: ItemSlot): boolean =>
    canAsk && character !== 'asked' && (!HANDS.includes(slot) || inHand === gear.weaponSet)
  // With the other weapons shown the engine was never asked for the numbers.
  const isWithout = useCalculated(({ stats, working, isFailed }) => !stats && !working && !isFailed)
  const reads = useWishesOf(slots.filter(isAsked))
  const isFollowed = useLive(({ state }) => state?.on === true)
  const { numbers, last } = useOwnMeasuring(slots.length > 0)
  const isNow = numbers?.status === 'calculated'
  const known = isNow ? numbers : last
  const own: Partial<Record<StatId, number>> = known ? shownNumbers(known.stats) : {}
  const today = own.life === undefined ? null : { life: own.life, shield: own.shield ?? 0 }
  const list = (names: readonly string[]): string => new Intl.ListFormat(language).format(names)
  const all = slots.map((slot, at) => {
    const read = reads.get(slot)
    const said =
      read === undefined || (isWithout && read === 'unknown') ? 'not-in-hand' : saidOf(read)
    const wishes = said === 'gain' && typeof read === 'object' ? read.wishes : []
    const [first] = wishes
    return {
      slot,
      own: ownIn(slot),
      goal: goalIn(slot),
      said,
      wishes: wishes.map(({ lines, instead, better }) => ({
        lines: words.lines(lines),
        instead: instead === null ? null : (words.lines([instead])[0] ?? null),
        better
      })),
      gain: first ? gainWords(first.gain, texts, words, isNow ? own : {}, list) : null,
      // Without a gain they stay in the order of the places.
      worth: first
        ? worthOf(first.gain, today)
        : (isUnmeasured(said) ? FIRST_UNKNOWN : NO_GAIN) - at
    }
  })
  const olds = [...reads.values()]
  const reading = all.filter(({ said }) => said === 'reading').length
  return {
    // While it measures nothing changes place under the person's hand.
    all: reading > 0 ? all : all.toSorted((a, b) => b.worth - a.worth),
    standing: standingOf({
      character,
      hasOwn: gear.hasOwn,
      named,
      missing: missing.length,
      said: all.map(({ said }) => said),
      otherSet: otherSet !== null
    }),
    read: all.length - reading,
    before: olds.includes('again')
      ? 'level'
      : olds.includes('anew')
        ? isFollowed
          ? 'other'
          : 'not-followed'
        : null,
    missing,
    otherSet
  }
}
