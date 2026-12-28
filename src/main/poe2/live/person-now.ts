import type { OwnNumbers, WeaponSet, WornPiece } from '../../../shared/poe2/live'
import type { LiveDesk } from './live-desk-type'
import { measuredOnce, type ownNumbers } from './own-numbers'
import { ownOfPlayed, stageOf } from './own-of-played'
import type { Played } from './played'

export function weaponSetAsked(raw: unknown): WeaponSet {
  if (raw !== undefined && raw !== 1 && raw !== 2) {
    throw new Error('Blocked by Path of Newbie: invalid weapon set')
  }
  return raw ?? 1
}

/** The person as far as the app knows, for their numbers and for what they copy. */
export function personNow(of: {
  readonly desk: Pick<LiveDesk, 'own' | 'state'>
  readonly pieces: () => Promise<readonly WornPiece[]>
  readonly played: () => Promise<Played>
  /** Another one for each build on the screens. */
  readonly buildId: () => number
  readonly measure: ReturnType<typeof ownNumbers>
  /** Somebody else's numbers may be in the engine now. */
  readonly measured: () => void
}) {
  const { desk, pieces, played, buildId } = of
  const measure = measuredOnce(of.measure)
  return {
    async numbers(weaponSet: WeaponSet = 1): Promise<OwnNumbers> {
      const mine = buildId()
      const { kept, saved } = await played()
      // Last, so that they are of the same character as the level and the points.
      const worn = await pieces()
      const own = desk.own()
      if (!own || !kept || !saved) {
        return { status: 'not-calculated', reason: 'not-known' }
      }
      const found = await measure(
        `${kept.id}/${mine}`,
        { ...stageOf(saved.build, own.level), weaponSet },
        { ...own, pieces: worn },
        kept.current ? null : saved.xml
      )
      of.measured()
      // They may have waited for a copied item, and another build came to the screens meanwhile.
      return mine === buildId() ? found : { status: 'not-calculated', reason: 'replaced' }
    },
    ownOf: ownOfPlayed(desk, pieces)
  }
}
