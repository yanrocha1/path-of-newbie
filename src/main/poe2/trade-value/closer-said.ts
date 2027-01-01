import type { CopiedCloser } from '../../../shared/poe2/copied-item'
import type { Checkable, CopiedWorth } from '../../../shared/poe2/trade'

/** What to tell of a second search the person asked for. Null when it was given up. */
export function closerSaid(
  second: CopiedWorth | null,
  both: (second: Checkable) => Checkable
): Checkable | CopiedCloser | null {
  switch (second?.is) {
    case undefined:
      return null
    case 'range':
    case 'none':
      return both(second)
    case 'wait':
    case 'stopped':
      return { is: 'wait', until: second.until }
    default:
      return { is: 'failed' }
  }
}
