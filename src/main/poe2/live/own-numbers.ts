import type { Poe2CalculatedStats, Poe2PhaseSelection } from '../../../shared/poe2/engine'
import type { ClassNameId } from '../../../shared/poe2/class-names'
import { shownNumbers } from '../../../shared/poe2/engine/shown-numbers'
import {
  jewelSlot,
  onBody,
  type OwnNumbers,
  type OwnSlot,
  type WeaponSet,
  type WornPiece
} from '../../../shared/poe2/live'
import { plannerGameDataReader, type PlannerGameData } from '../build/planner-game-data'
import { GAVE_WAY } from '../engine/pob-engine-loan'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import type { PobEngineService } from '../engine/pob-engine-service'
import { jewelsLeftOut } from './jewels-left-out'
import { ownOnlyXml, progressAt, type Progress } from './own-only-xml'
import type { EnteredAt } from '../../../shared/poe2/live/entered-at'
import type { PassivePoints } from './passive-points'
import { NO_REWARDS_KNOWN, type PersonRewards } from '../../../shared/poe2/leveling/person-rewards'
import type { SaidAttributes } from './own-attributes'
import { putOn } from './put-on'

export type OwnCharacter = {
  readonly level: number
  readonly taken: readonly number[]
  readonly className: ClassNameId | null
  readonly pieces: readonly WornPiece[]
  readonly points: PassivePoints
  /** What the elemental resistances lose, by the areas of the game's log: only the AI's tools use it. */
  readonly penalty?: number | null
  /** The level they were when each point went in. */
  readonly enteredAt?: EnteredAt
  readonly said?: SaidAttributes | null
  readonly rewards?: PersonRewards
}

/** What the screen shows and a bonus nobody knows of may raise. */
const LEANS = ['fire', 'cold', 'lightning', 'spirit'] as const

const OF_FIRST: ReadonlySet<OwnSlot> = new Set(['Weapon 1', 'Weapon 2'])
const OF_SECOND: ReadonlySet<OwnSlot> = new Set(['Weapon 1 Swap', 'Weapon 2 Swap'])

const nothing = <T extends object>(all: T): T =>
  Object.fromEntries(Object.keys(all).map((key) => [key, null])) as T

/** Without what nobody told: a number that leans on it would be of nobody. */
export function onlyKnown(
  stats: Poe2CalculatedStats,
  progress: Progress,
  knowsHits: boolean,
  /** No bonus of the campaign that gives Spirit is left to know of. */
  knowsSpirit = false
): Poe2CalculatedStats {
  const { resources, resistances, defences, offence } = stats
  const { fire, cold, lightning, chaos } = resistances
  const { armour, physicalDamageReduction, evasion, evadeChance, physMaxHit } = defences
  return {
    ...stats,
    ...(progress === 'unknown' && {
      resistances: {
        fire: { ...fire, value: null, overCap: null },
        cold: { ...cold, value: null, overCap: null },
        lightning: { ...lightning, value: null, overCap: null },
        chaos
      },
      defences: {
        ...nothing(defences),
        armour,
        physicalDamageReduction,
        evasion,
        evadeChance,
        physMaxHit
      }
    }),
    // Spirit is all given by the campaign and the pieces.
    ...(progress !== 'end' &&
      !knowsSpirit && {
        resources: { ...resources, spirit: null, spiritReserved: null, spiritUnreserved: null }
      }),
    ...(!knowsHits && {
      offence: {
        ...nothing(offence),
        damageSource: offence.damageSource,
        fullDpsSource: offence.fullDpsSource,
        skills: [],
        herald: undefined,
        unknown: undefined,
        unknownSkill: undefined
      }
    })
  }
}

/** The numbers of the person as they are now: their level, their points and the pieces they said they
 *  wear, with the skills of the build their level allows. Without any piece there is no honest one. */
export function ownNumbers(
  service: Pick<PobEngineService, 'borrowShown'>,
  gameData: () => Promise<PlannerGameData> = plannerGameDataReader(
    getPobEngineResourcePaths().pobRoot
  )
) {
  const asked = { 1: 0, 2: 0 }
  return async (
    stage: Poe2PhaseSelection,
    own: OwnCharacter,
    /** Of their build, when it is not the one on the screens. */
    other: string | null = null
  ): Promise<OwnNumbers> => {
    const weaponSet = stage.weaponSet ?? 1
    const mine = (asked[weaponSet] += 1)
    // With the weapons of the other set on, the engine may answer for that one: they stay only for
    // who has none in this, and then the answer says so.
    const others = weaponSet === 2 ? OF_FIRST : OF_SECOND
    const known = onBody(own.pieces)
    const isInHand = known.some(({ slot }) => (weaponSet === 2 ? OF_SECOND : OF_FIRST).has(slot))
    const worn = isInHand ? known.filter(({ slot }) => !others.has(slot)) : known
    if (worn.length === 0) {
      return { status: 'not-calculated', reason: 'no-pieces' }
    }
    const game = await gameData()
    const progress = progressAt(own.level)
    const { left, assumed, isOnlyRest } = own.rewards ?? NO_REWARDS_KNOWN
    const emptySockets = own.taken.filter(
      (id) =>
        own.points.byId.get(id)?.isSocket && !own.pieces.some(({ slot }) => slot === jewelSlot(id))
    ).length
    const measured = await service.borrowShown<OwnNumbers>(async (engine, saved, isAwaited) => {
      // While this waited for its turn the person took another point.
      if (mine !== asked[weaponSet]) {
        return { status: 'not-calculated', reason: 'replaced' }
      }
      const measure = async (withSkills: boolean) => {
        const { xml, withoutAscendancy } = ownOnlyXml(other ?? saved, stage, own, game, withSkills)
        if (isAwaited()) {
          return GAVE_WAY
        }
        await engine.loadBuild(xml, { cleanAfter: false })
        if (isAwaited()) {
          return GAVE_WAY
        }
        const { spec, skillSet, mainSocketGroup } = stage
        const phase = { spec, itemSet: 1, weaponSet, configSet: 1, level: own.level }
        // Without the main skill of the build the engine goes by the first one of the file, which in a
        // planner's may be a Herald or an aura: its zero would be told as the damage of the person.
        const skills = {
          ...(skillSet !== undefined && { skillSet }),
          ...(mainSocketGroup !== undefined && { mainSocketGroup })
        }
        let { stats } = (await engine.selectPhase(withSkills ? { ...phase, ...skills } : phase))
          .data
        const on = await putOn(engine, worn, isAwaited)
        if (!on) {
          return GAVE_WAY
        }
        // The place of an unread one stays empty, and the screen says so.
        const { unread } = on
        stats = on.stats ?? stats
        if (isAwaited()) {
          return GAVE_WAY
        }
        const fitted = await engine.fitAttributes({
          isWorn: true,
          others: known
            .filter(({ slot }) => !worn.some((one) => one.slot === slot))
            .map(({ text }) => text),
          ...own.said
        })
        stats = fitted.stats
        const attributes = { ...fitted.fit, said: own.said != null }
        // Also when their weapons do not suit the main skill: another one of the build may.
        if (stats.phase.activeWeaponSet !== weaponSet || !shownNumbers(stats).damage) {
          if (isAwaited()) {
            return GAVE_WAY
          }
          ;({ stats } = (await engine.recalc({ weaponSet })).data)
        }
        return { stats, unread, withoutAscendancy, withSkills, attributes }
      }
      let found = await measure(true)
      if (found === GAVE_WAY) {
        return found
      }
      // Nobody can reserve more Spirit than they have: these are not the skills they use.
      if ((found.stats.resources.spiritUnreserved ?? 0) + (left.spirit ?? 0) < 0) {
        found = await measure(false)
        if (found === GAVE_WAY) {
          return found
        }
      }
      const { stats, unread, withoutAscendancy, withSkills, attributes } = found
      if (unread.length === worn.length) {
        return { status: 'not-calculated', reason: 'engine-error' }
      }
      const jewels = await engine.read((send) => jewelsLeftOut(send, own.pieces))
      const weapon = weaponSet === 2 ? 'Weapon 1 Swap' : 'Weapon 1'
      const isArmed = worn.some(({ slot }) => slot === weapon && !unread.includes(slot))
      return {
        status: 'calculated',
        // Without the skills what is left is the attack of the weapon, which is not how they hit.
        stats: onlyKnown(stats, progress, isArmed && withSkills, !left.spirit),
        ownPieces: worn.length - unread.length,
        unread,
        ...(jewels.length > 0 && { jewels }),
        withoutAscendancy,
        progress,
        ...(LEANS.some((number) => left[number]) && { rewardsUnknown: true as const }),
        ...(isOnlyRest && { restUnknown: true as const }),
        ...(assumed && { bonusesAssumed: true as const }),
        ...(emptySockets > 0 && { emptySockets }),
        attributes
      }
    })
    return 'reason' in measured && !('status' in measured)
      ? { status: 'not-calculated', reason: measured.reason }
      : (measured as OwnNumbers)
  }
}

/** The screens and the AI ask for the same numbers: each set of weapons is measured once
 *  while nothing changes. */
export function measuredOnce(measure: ReturnType<typeof ownNumbers>) {
  type Asked = { readonly of: string; readonly numbers: Promise<OwnNumbers> }
  const last: Record<WeaponSet, Asked | null> = { 1: null, 2: null }
  return (
    buildId: number | string,
    stage: Poe2PhaseSelection,
    own: OwnCharacter,
    other: string | null = null
  ): Promise<OwnNumbers> => {
    const { level, taken, className, pieces, said, rewards } = own
    const of = JSON.stringify([buildId, stage, level, taken, className, pieces, said, rewards])
    const set = stage.weaponSet ?? 1
    const before = last[set]
    if (before?.of === of) {
      return before.numbers
    }
    const mine = { of, numbers: measure(stage, own, other) }
    last[set] = mine
    const forget = (): void => {
      last[set] = last[set] === mine ? null : last[set]
    }
    // What could not be measured now may be in a moment.
    mine.numbers.then(({ status }) => status === 'calculated' || forget(), forget)
    return mine.numbers
  }
}
