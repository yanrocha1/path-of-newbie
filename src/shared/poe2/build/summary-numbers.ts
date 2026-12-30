import type { Poe2CalculatedStats, Poe2Unrecognised } from '../engine'
import { estimateBeside, shownEstimate, unknownDamageOf } from '../engine/shown-numbers'
import { OWN_SLOTS } from '../live/own-pieces'
import { officialGem } from './game-names'

/** Said of any name the game does not have: the written one may be somebody's sentence. */
export const UNKNOWN_NAME = 'not recognised'
const HERALD_LEAVES_OUT =
  'the hits of the attack itself, flat damage of items, other enemies hit by the explosion, the explosion of a dying enemy, any Decay that is wasted, and a limit to the Decay on a target, which the data does not tell'
const HERALD_NEEDS =
  "on a living enemy the explosion only comes by using Dreamer's Wrath; without it, only when an attack kills"
const MAX_SKILLS_DPS = 12

function round1(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10
}

function round0(value: number | null): number | null {
  return value === null ? null : Math.round(value)
}

/** Never as the file names them: a name nobody knows may be somebody's sentence. */
function leftOutSummary({ pieces, gems, points }: Poe2Unrecognised): Record<string, unknown> {
  const known: readonly string[] = OWN_SLOTS
  const placeSaid = (place: string): string =>
    known.includes(place)
      ? place
      : place.startsWith('Jewel ')
        ? 'a jewel in the tree'
        : 'another place'
  return {
    why: 'the app does not know these, so no number above counts them: say so when it matters',
    ...(pieces.length > 0 ? { itemsIn: pieces.map(({ place }) => placeSaid(place)) } : {}),
    ...(gems.length > 0 ? { gems: gems.length } : {}),
    ...(points.length > 0 ? { passivePoints: points.length } : {})
  }
}

/** What the damage above is, when it is not the engine's own number for the main skill. */
function damageSaid(calculated: Poe2CalculatedStats): Record<string, unknown> {
  const herald = shownEstimate(calculated)
  const beside = estimateBeside(calculated)
  const unknown = unknownDamageOf(calculated)
  if (unknown) {
    const skill = officialGem(calculated.offence.unknownSkill ?? '') ?? 'the main skill'
    return {
      notKnown:
        unknown === 'stored'
          ? `the whole damage of ${skill}: it gathers something and gives it back as damage, and the number above is only of its hit. Say it is a part, and never give a number for the rest`
          : `the damage of ${skill}: the engine has no number for it. Say so, and never give a number`
    }
  }
  return herald
    ? {
        estimate: {
          of: `the explosion of ${officialGem(herald.name) ?? UNKNOWN_NAME}, which the engine does not count: the damage above is worked out by the app and not checked in the game. Always say it is an estimate`,
          decayAppliedBy: officialGem(herald.source) ?? UNKNOWN_NAME,
          decayPerHit: round1(herald.decayPerHit),
          hitsPerSecond: round1(herald.hits),
          secondsPerExplosion: round1(herald.cycle),
          decayStored: round0(herald.stored),
          explosionDamage: round0(herald.explosion),
          attackDamagePerSecond: round0(herald.attack),
          twoDamages:
            'the attack and the explosion are two damages: give each its own number, never the two added. A change that raises one and lowers the other is not simply better: say the loss',
          needs: HERALD_NEEDS,
          leavesOut: HERALD_LEAVES_OUT
        }
      }
    : beside
      ? {
          estimateBeside: {
            of: `the explosion of ${officialGem(beside.name) ?? UNKNOWN_NAME}, smaller than the damage above and not in it: worked out by the app and not checked in the game. Always say it is an estimate`,
            damagePerSecond: round0(beside.damagePerSecond),
            twoDamages:
              'a change that raises one of the two and lowers the other is not simply better: say the loss',
            needs: HERALD_NEEDS
          }
        }
      : {}
}

export function calculatedNumbersSummary(calculated: Poe2CalculatedStats): Record<string, unknown> {
  const skills = calculated.offence.skills.slice(0, MAX_SKILLS_DPS).map((sk) => ({
    name: officialGem(sk.name) ?? UNKNOWN_NAME,
    dps: round1(sk.dps),
    ...(sk.count > 1 ? { count: sk.count } : {})
  }))
  return {
    source: 'calculated-now',
    pobVersion: calculated.pobVersion,
    life: round0(calculated.resources.life),
    energyShield: round0(calculated.resources.energyShield),
    mana: round0(calculated.resources.mana),
    spirit: round0(calculated.resources.spirit),
    spiritUnreserved: round0(calculated.resources.spiritUnreserved),
    attributes: {
      str: round0(calculated.attributes.str),
      dex: round0(calculated.attributes.dex),
      int: round0(calculated.attributes.int)
    },
    resistances: {
      fire: calculated.resistances.fire,
      cold: calculated.resistances.cold,
      lightning: calculated.resistances.lightning,
      chaos: calculated.chaosImmune
        ? 'immune: chaos resistance means nothing here'
        : calculated.resistances.chaos
    },
    totalEhp: round0(calculated.defences.totalEhp),
    armour: round0(calculated.defences.armour),
    physicalDamageReduction: round0(calculated.defences.physicalDamageReduction),
    evasion: round0(calculated.defences.evasion),
    evadeChance: round0(calculated.defences.evadeChance),
    regeneration: {
      life: round1(calculated.regeneration.life),
      energyShield: round1(calculated.regeneration.energyShield),
      mana: round1(calculated.regeneration.mana)
    },
    offence: {
      // Whose numbers these are: fullDps on its own, and the ones after it, which are one minion's.
      fullDpsSource: calculated.offence.fullDpsSource ?? 'player',
      mainSkillSource: calculated.offence.damageSource ?? 'player',
      fullDps: round1(calculated.offence.fullDps),
      combinedDps: round1(calculated.offence.combinedDps),
      totalDps: round1(calculated.offence.totalDps),
      averageHit: round1(calculated.offence.averageHit),
      speed: round1(calculated.offence.speed),
      critChance: round1(calculated.offence.critChance),
      critMultiplier: round1(calculated.offence.critMultiplier),
      hitChance: round1(calculated.offence.hitChance),
      ...(skills.length > 0 ? { skills } : {}),
      ...damageSaid(calculated)
    },
    ...(calculated.unrecognised ? { leftOut: leftOutSummary(calculated.unrecognised) } : {})
  }
}
