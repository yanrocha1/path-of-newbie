import { useMemo } from 'react'
import type { Poe2Build } from '../../../../shared/poe2/build'
import type { StatId } from '../../../../shared/poe2/highlight-targets'
import { buildName } from '../../../../shared/poe2/build/build-name'
import { saidLevel } from '../../../../shared/poe2/build/build-view'
import { EXAMPLE_CHARACTER } from '../data/example-build'
import { useText } from '../i18n/use-text'
import { liveCharacter, useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { WeaponSet } from '../../../../shared/poe2/live'
import {
  shownDamageOf,
  shownDamageSkill,
  shownNumbers,
  numberFacts,
  type NumberFacts,
  type DamageOf,
  type DamageSkill
} from './calculated'
import { useBuild } from './current-build'
import { momentOf, useKeptBuilds } from './kept-builds'
import { keptName } from './kept-words'
import { moreNumbers, type MoreNumbers } from './more-numbers'
import { useCalculatedWith } from './other-weapons'
import { weaponsInstead } from './weapons-counted'

export type ShownCharacter = {
  name: string
  className: string
  /** Null before the first one is chosen. */
  ascendancy: string | null
  /** Null when the file does not say it. */
  level: number | null
  /** A missing number is not known: never zero. */
  stats: Partial<Record<StatId, number>>
  damageOf: DamageOf
  /** The skill the damage is of; null when it adds up several, and missing when there is none. */
  damageSkill?: DamageSkill | undefined
  /** What is said in words: immunity, an estimate, or a damage nobody can calculate. */
  facts?: NumberFacts | null
  /** Null until the engine worked them out. */
  more: MoreNumbers | null
  /** The engine is still at it; until it ends, the numbers are the last ones. */
  calculating: boolean
  example: boolean
  /** The file does not say the ordinary items: what comes from them is not known. */
  withoutItems: boolean
  /** The set the numbers are of, when it is not the one asked for. */
  weaponsInstead?: WeaponSet | null
}

/** The level the game or the person said; null when only the build has one. */
export function useOwnLevel(): number | null {
  const build = useBuild((state) => state.build)
  return useLive((live) => ownLevel(build, live))
}

export const ownLevelNow = (): number | null =>
  ownLevel(useBuild.getState().build, useLive.getState())

function ownLevel(
  build: Poe2Build | null,
  { game, byHand }: ReturnType<typeof useLive.getState>
): number | null {
  const own = {
    game: game?.elsewhere ? null : game,
    byHand: build ? byHand[ownerOf(build)] : undefined
  }
  return liveCharacter(own, null).level
}

/** Whose data the right side shows: the imported build's, the example's, or nobody's. The numbers are
 *  with the weapons in hand, or with those of `weaponSet`. */
export function useShownCharacter(weaponSet?: WeaponSet): ShownCharacter | null {
  const { t, l } = useText()
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const label = useKeptBuilds(
    ({ kept }) => kept.find((one) => momentOf(one) === build?.source.importedAt)?.label ?? ''
  )
  const buildKey = useBuild((state) => state.told?.key ?? '')
  const { of, stage, stats: now, working, last } = useCalculatedWith(weaponSet)
  const game = useLive((state) => state.game)
  const byHand = useLive((state) => (build ? state.byHand[ownerOf(build)] : undefined))
  return useMemo(() => {
    if (source === 'example') {
      return {
        ...EXAMPLE_CHARACTER,
        name: l(EXAMPLE_CHARACTER.name),
        level: EXAMPLE_CHARACTER.stats.level,
        damageOf: 'player',
        calculating: false,
        example: true,
        withoutItems: false
      }
    }
    if (source !== 'build' || !build || !selection) {
      return null
    }
    const { className, ascendancy } = build.character
    // The same one as in Playing: what the game or the person said, else the file's.
    // A character of another class has a level of its own.
    const own = game?.elsewhere ? null : game
    const { level } = liveCharacter({ game: own, byHand }, saidLevel(build))
    const isCurrent = of === stage
    const calculating = isCurrent && working
    // Never the file's own: they are old, and belong to the stage it was saved with.
    // While new ones are worked out, the last ones of this build stay.
    const found =
      (isCurrent ? now : null) ?? (calculating && last?.buildKey === buildKey ? last.stats : null)
    const worked = found ? shownNumbers(found) : {}
    // They come from the items, which a file of the game's planner does not have.
    const { fire: _f, cold: _c, lightning: _l, chaos: _h, ...withoutItems } = worked
    const isPlanner = build.source.kind === 'planner'
    const stats = isPlanner ? withoutItems : worked
    const more = found ? moreNumbers(found) : null
    return {
      name: keptName({ t }, { label, name: buildName(build) }),
      className,
      ascendancy: ascendancy === 'None' ? null : ascendancy,
      level,
      stats,
      damageOf: found ? shownDamageOf(found) : 'player',
      damageSkill: found ? shownDamageSkill(found) : undefined,
      facts: found ? numberFacts(found) : null,
      // The gems reserve Spirit that the pieces would give: less than none is of nobody.
      more:
        more && isPlanner
          ? {
              ...more,
              effectiveLife: null,
              spirit: more.spirit && more.spirit.free < 0 ? null : more.spirit
            }
          : more,
      calculating,
      example: false,
      withoutItems: isPlanner,
      weaponsInstead: weaponsInstead(found, weaponSet)
    }
  }, [
    source,
    build,
    selection,
    label,
    buildKey,
    of,
    stage,
    now,
    working,
    last,
    game,
    byHand,
    weaponSet,
    t,
    l
  ])
}
