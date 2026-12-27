import type { LiveDesk } from './live-desk-type'
import type { Strayed } from './own-pieces'
import { isByBuild } from './piece-piles'

/** Between the character played before and the one played now: what was kept in the meantime may be of
 *  the wrong one. */
export function betweenCharacters(desk: Pick<LiveDesk, 'who' | 'state' | 'vouchedAt'>): {
  readonly look: () => void
  readonly strayed: () => Strayed | null
} {
  let strayed: Strayed | null = null
  let lastPlayed: string | null = null
  return {
    strayed: () => strayed,
    look: () => {
      const who = desk.who()
      if (who.is === 'anyone' || (who.is === 'character' && isByBuild(who.key))) {
        // One chosen by hand is nobody the game told of: nothing can have strayed from there.
        strayed = lastPlayed = null
      } else if (who.is === 'character' && who.key !== lastPlayed) {
        // Played elsewhere while the app was closed: the one it knew before is there too.
        const from = lastPlayed ?? desk.state().switched?.from
        strayed = from ? { from, to: who.key, since: desk.vouchedAt(from) } : null
        lastPlayed = who.key
      }
    }
  }
}
