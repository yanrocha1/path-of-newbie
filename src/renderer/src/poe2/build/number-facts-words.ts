import type { NumberFacts } from '../../../../shared/poe2/engine/shown-numbers'
import type { HeraldEstimate } from '../../../../shared/poe2/engine'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { Poe2Texts } from '../i18n/texts'

type Words = Pick<GameWords, 'name'>
type Texts = Pick<Poe2Texts, 't' | 'n'>

/** How the estimate is made, step by step, and what it leaves out. */
export function sayEstimate(
  herald: HeraldEstimate,
  { t, n }: Texts,
  words: Words
): readonly string[] {
  const { cycle, hits, stored, explosion } = herald
  return [
    t('heraldHits', {
      source: words.name('gems', herald.source),
      each: n(herald.decayPerHit, 1),
      decay: n(herald.decay),
      level: herald.level,
      increased: n(herald.increased, 2)
    }),
    ...(cycle === null || hits === null || stored === null || explosion === null
      ? [t('heraldNoRate')]
      : [
          t('heraldStored', {
            cycle: n(cycle, 1),
            hits: n(hits, 2),
            stored: n(Math.round(stored)),
            rest: n(herald.rest, 1)
          }),
          t('heraldExplosion', {
            explosion: n(Math.round(explosion)),
            stored: n(Math.round(stored)),
            scale: n(herald.scale, 2),
            cycle: n(cycle, 1)
          })
        ]),
    t('heraldMissing')
  ]
}

/** What the damage leaves out, for the hint of its place. */
export const sayUnknownDamage = (
  { why, skill }: NonNullable<NumberFacts['unknownDamage']>,
  { t }: Pick<Poe2Texts, 't'>,
  words: Words
): string =>
  t(why === 'stored' ? 'damageStored' : 'damageZero', { skill: words.name('gems', skill) })

/** The skill a damage is of, with what kind of number it is. */
export const sayDamageOwner = (
  skill: string,
  { estimate, unknownDamage }: Pick<NumberFacts, 'estimate' | 'unknownDamage'>,
  { t }: Pick<Poe2Texts, 't'>
): string =>
  estimate
    ? t('estimateTitle', { skill })
    : unknownDamage?.why === 'stored'
      ? t('partTitle', { skill })
      : skill

/** One line for a place without a hint of its own; null when the damage is the engine's own number. */
export const sayDamageFact = (
  { estimate, unknownDamage }: Pick<NumberFacts, 'estimate' | 'unknownDamage'>,
  texts: Texts,
  words: Words
): string | null =>
  estimate
    ? sayEstimate(estimate, texts, words).join(' ')
    : unknownDamage && sayUnknownDamage(unknownDamage, texts, words)

/** So that another cycle or another pace of hits never looks like a gain. */
export const paceOf = (estimate: HeraldEstimate | null | undefined): string =>
  estimate && (estimate.cycle !== estimate.usualCycle || estimate.hits !== estimate.usualHits)
    ? `${estimate.cycle}/${estimate.hits}`
    : ''
