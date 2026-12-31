import type { Poe2BuildAsks, Poe2CheckUp, Poe2SpiritSkill } from '../../../shared/poe2/engine'
import { needAt } from '../../../shared/poe2/live/look-ahead'
import { checkUp as findingsOf } from '../../../shared/poe2/upgrades'

const ATTRIBUTES = ['str', 'dex', 'int'] as const

/** The main skill is measured even while the person cannot use it: what it asks is not of today, and what
 *  the others ask is. */
export async function withoutSkillsToCome(
  found: Poe2CheckUp,
  level: number,
  isToCome: (gem: string) => boolean,
  readAsks: () => Promise<Poe2BuildAsks | null>
): Promise<Poe2CheckUp> {
  const { attributes, spirit, spiritLeft } = found.facts
  const later = ATTRIBUTES.filter((name) => {
    const { by } = attributes[name]
    return by !== undefined && 'gem' in by && isToCome(by.gem)
  })
  const skills: readonly Poe2SpiritSkill[] =
    spirit?.skills.filter(({ name, isGem }) => !isGem || !isToCome(name)) ?? []
  const hasSpiritLater = spirit !== undefined && skills.length < spirit.skills.length
  if (later.length === 0 && !hasSpiritLater) {
    return found
  }
  const asks = later.length > 0 ? await readAsks() : null
  const now = { ...attributes }
  for (const name of later) {
    const { need, by } = asks ? needAt(asks, name, level) : { need: 0, by: null }
    now[name] = { now: attributes[name].now, need, ...(by && { by }) }
  }
  const facts = { ...found.facts, attributes: now }
  if (spirit && hasSpiritLater) {
    const sum = (all: readonly Poe2SpiritSkill[]): number =>
      all.reduce((total, one) => total + one.spirit, 0)
    // Each skill says what it keeps before what makes them all keep less.
    const asked = Math.round((spirit.asked * sum(skills)) / Math.max(1, sum(spirit.skills)))
    facts.spirit = { ...spirit, asked, skills }
    facts.spiritLeft = spiritLeft + spirit.asked - asked
  }
  return { ...found, facts, findings: findingsOf(facts) }
}
