import type { Poe2WishGain } from '../../../../shared/poe2/engine'

/** What the person has today, for a number of life to be weighed against a share of damage. */
export type OwnToday = { readonly life: number; readonly shield: number }

const USUAL_TODAY: OwnToday = { life: 1000, shield: 500 }
/** Whatever the build is short of comes first. */
const MENDS = 10
const LEAST = 0.01

/** How much one gain is worth, all in the same measure: about the share the character grows by. */
export function worthOf(gain: Poe2WishGain, today: OwnToday | null): number {
  if (gain.is === 'mend') {
    return MENDS + (gain.missing > 0 ? (gain.missing - gain.left) / gain.missing : 0)
  }
  if (gain.is === 'share') {
    return gain.by
  }
  const { life, shield } = today ?? USUAL_TODAY
  const whole = Math.max(1, life + shield)
  switch (gain.what[0]) {
    case 'fire':
    case 'cold':
    case 'lightning':
    case 'chaos':
      // Below the limit each point saves more the closer it gets to it.
      return gain.short === null
        ? (gain.by * gain.what.length) / 300
        : Math.min(gain.by, gain.short) / (25 + gain.short) / 3
    case 'life':
      return gain.by / whole
    case 'shield':
      // Chaos takes twice as much of it.
      return gain.by / whole / 2
    case 'moveSpeed':
      return gain.by * 0.15
    default:
      return LEAST
  }
}
