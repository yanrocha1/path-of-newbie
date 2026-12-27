import type { Poe2AskedBy, Poe2CheckUp, Poe2CheckUpFacts } from '../../../shared/poe2/engine'
import { checkUp } from '../../../shared/poe2/upgrades'
import { spiritSkills } from './build-asks'
import type { EngineReading } from './pob-engine-readings'
import { asList, asRec, numOrNull, type Rec } from './pob-engine-upgrade-values'

const amount = (v: unknown): number => numOrNull(v) ?? 0

export function askedBy(raw: unknown): Poe2AskedBy | null {
  const { slot, gem } = asRec(raw)
  return typeof slot === 'string' ? { slot } : typeof gem === 'string' ? { gem } : null
}

function factsOf(root: Rec): Poe2CheckUpFacts {
  const [resistances, rewards, attributes, charms, mana] = [
    root.resistances,
    root.rewards,
    root.attributes,
    root.charms,
    root.mana
  ].map(asRec)
  const resistance = (name: string) => {
    const { now, cap } = asRec(resistances[name])
    return { now: amount(now), cap: amount(cap) }
  }
  const attribute = (name: string) => {
    const { now, need, by } = asRec(attributes[name])
    const from = askedBy(by)
    return { now: amount(now), need: amount(need), ...(from && { by: from }) }
  }
  const spirit = asRec(root.spirit)
  const boots = root.boots ? asRec(root.boots) : null
  return {
    level: amount(root.level),
    resistances: {
      fire: resistance('fire'),
      cold: resistance('cold'),
      lightning: resistance('lightning'),
      chaos: resistance('chaos')
    },
    resistancePenalty: amount(root.resistancePenalty),
    campaign: root.campaign === true,
    rewards: {
      anyTaken: rewards.anyTaken === true,
      spirit: amount(rewards.spirit),
      fire: amount(rewards.fire),
      cold: amount(rewards.cold),
      lightning: amount(rewards.lightning)
    },
    chaosImmune: root.chaosImmune === true,
    attributes: { str: attribute('str'), dex: attribute('dex'), int: attribute('int') },
    spiritLeft: amount(root.spiritLeft),
    spirit: {
      asked: amount(spirit.asked),
      has: amount(spirit.has),
      skills: spiritSkills(spirit.skills)
    },
    emptySlots: Array.isArray(root.emptySlots) ? root.emptySlots.map(String) : [],
    emptyRunes: asList(root.emptyRunes).map(({ slot, count }) => ({
      slot: String(slot),
      count: amount(count)
    })),
    boots: boots && {
      name: String(boots.name ?? ''),
      unique: boots.unique === true,
      now: amount(boots.now),
      best: amount(boots.best),
      common: amount(boots.common)
    },
    charms: { worn: amount(charms.worn), limit: amount(charms.limit) },
    thaws: root.thaws === true,
    mana: { pool: amount(mana.pool), spent: amount(mana.spent), back: amount(mana.back) }
  }
}

export const buildCheckUp: EngineReading<Poe2CheckUp> = async (send) => {
  const facts = factsOf(asRec(await send({ op: 'checkUp' })))
  return { facts, findings: checkUp(facts) }
}
