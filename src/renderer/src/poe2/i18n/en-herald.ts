import type { ptHerald } from './pt-herald'

export const enHerald = {
  chaosImmune: 'Immune',
  chaosImmuneWhy: 'With Chaos Inoculation, chaos damage does nothing to you.',
  estimate: 'estimate',
  estimateTitle: '{skill}, estimate',
  partTitle: '{skill}, only a part',
  heraldBeside: '{skill}, estimate: {damage} a second, not in the damage shown',
  heraldBesideWhy:
    'The damage shown is of the attack, which is bigger. The app does not add the two.',
  heraldLine: '{skill}, estimate: one explosion every {cycle} s, {hits} hits a second',
  heraldHits:
    'Each hit of {source} applies {each} Decay: {decay} from the gem at level {level}, times {increased} from increases.',
  heraldStored:
    'In {cycle} s, at {hits} hits a second, {stored} Decay builds up. The explosion takes {rest} s, with no hits.',
  heraldExplosion:
    'The explosion deals {explosion} chaos damage: {stored} Decay, times {scale}. Damage per second is that divided by the {cycle} s.',
  heraldMissing:
    "Not counted: the hits of the attack itself, flat damage from items, other enemies in the explosion, the explosion of a dying enemy, wasted Decay, and a limit to the Decay on an enemy, which the data does not tell. On a living enemy the explosion only comes when you use Dreamer's Wrath; without it, only when the attack kills. Not checked in the game.",
  heraldCycle: 'Seconds between explosions',
  heraldHitsField: 'Hits a second',
  heraldStart:
    'Values of the app: {hits} hits a second, from attack speed and chance to hit; and {cycle} s, the time to build up {full} Decay, when the game marks the enemy.',
  heraldBetween: 'From {min} to {max}',
  heraldUse: 'Use these values',
  heraldReset: 'Back to the values of the app',
  heraldFailed: 'Could not keep them. Try again.',
  heraldNoRate: 'The engine does not say how many hits a second the attack makes. Write how many.',
  damageCannot: 'The app cannot calculate it',
  damageCannotOf: 'The app cannot calculate the damage of {skill}.',
  damageStored:
    '{skill} builds something up and gives it back as damage. The engine only counts its hit; the app cannot calculate what comes back as damage.',
  damageZero: 'The engine has no damage number for {skill}.',
  numbersEstimate: 'The damage of {skill} is an estimate of the app, not checked in the game.'
} satisfies Record<keyof typeof ptHerald, string>
