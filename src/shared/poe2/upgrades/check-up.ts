import { whatToTurnOff } from '../live/look-ahead'
import type { Poe2CheckUpBasis, Poe2CheckUpFacts, Poe2CheckUpFinding } from '../engine/check-up'

const ELEMENTS = ['fire', 'cold', 'lightning'] as const
const ATTRIBUTES = ['str', 'dex', 'int'] as const
/** A fight with a boss lasts longer than this. */
const SHORT_MANA_SECONDS = 10

type Unmarked = Exclude<keyof Poe2CheckUpFacts['rewards'], 'anyTaken'>

/** What the build lacks, the most urgent first: what does not work, then the holes in its defence,
 *  then what is empty, then what most players would want. */
export function checkUp(facts: Poe2CheckUpFacts): readonly Poe2CheckUpFinding[] {
  const { attributes, resistances, spiritLeft, spirit, boots, charms, mana, rewards } = facts
  const mayHave = (what: Unmarked): number => (rewards.anyTaken ? 0 : rewards[what])
  /** Few reach the limit before the end of the acts, and nobody needs to. */
  const basisOf = (element: (typeof ELEMENTS)[number]): Poe2CheckUpBasis => {
    const { now, cap } = resistances[element]
    if (facts.campaign && now >= 0) {
      return 'advice'
    }
    return now + mayHave(element) >= (facts.campaign ? 0 : cap) ? 'unsure' : 'missing'
  }
  const maybe = spiritLeft + mayHave('spirit') < 0 ? mayHave('spirit') : 0
  const { chaos } = resistances
  const drain = mana.spent - mana.back
  const seconds = drain > 0 ? mana.pool / drain : Infinity
  return [
    ...ATTRIBUTES.map((attribute) => ({ attribute, ...attributes[attribute] }))
      .filter(({ now, need }) => now < need)
      .map((one) => ({ basis: 'broken', kind: 'attribute', ...one }) as const),
    ...(spiritLeft < 0
      ? [
          {
            basis: spiritLeft + mayHave('spirit') >= 0 ? 'unsure' : 'broken',
            kind: 'spirit',
            short: -spiritLeft,
            ...(maybe > 0 && { maybe }),
            ...(spirit && {
              fit: {
                asked: spirit.asked,
                has: spirit.has,
                off: whatToTurnOff(spirit.skills, -spiritLeft - maybe)
              }
            })
          } as const
        ]
      : []),
    ...ELEMENTS.map((element) => ({ element, ...resistances[element] }))
      .filter(({ now, cap }) => now < cap)
      .toSorted((a, b) => a.now - a.cap - (b.now - b.cap))
      .map((one) => ({ basis: basisOf(one.element), kind: 'resistance', ...one }) as const),
    ...(facts.chaosImmune || chaos.now >= chaos.cap
      ? []
      : [
          {
            // Below zero it is a hole; above, how much is enough is a matter of opinion.
            basis: chaos.now < 0 ? 'missing' : 'advice',
            kind: 'resistance',
            element: 'chaos',
            ...chaos
          } as const
        ]),
    ...facts.emptySlots.map((slot) => ({ basis: 'missing', kind: 'empty-slot', slot }) as const),
    ...facts.emptyRunes.map((one) => ({ basis: 'missing', kind: 'empty-runes', ...one }) as const),
    ...(charms.worn < charms.limit
      ? [{ basis: 'missing', kind: 'empty-charms', count: charms.limit - charms.worn } as const]
      : []),
    ...(boots && boots.now < boots.common
      ? [
          {
            basis: 'advice',
            kind: 'slow-boots',
            name: boots.name,
            unique: boots.unique,
            now: boots.now,
            common: boots.common,
            best: boots.best
          } as const
        ]
      : []),
    ...(seconds < SHORT_MANA_SECONDS ? [{ basis: 'advice', kind: 'mana', seconds } as const] : []),
    ...(facts.thaws ? [] : [{ basis: 'advice', kind: 'freeze' } as const])
  ].toSorted((a, b) => URGENCY.indexOf(a.basis) - URGENCY.indexOf(b.basis))
}

const URGENCY = ['broken', 'missing', 'unsure', 'advice']
