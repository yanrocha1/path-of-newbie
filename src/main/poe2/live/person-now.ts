import { fileSlot } from '../../../shared/poe2/build/build-view'
import {
  OWN_SLOTS,
  type GoalPlace,
  type LastOwnNumbers,
  type OwnNumbers,
  type WeaponSet,
  type WornPiece
} from '../../../shared/poe2/live'
import { itemTextIn } from '../build/item-text'
import type { LastNumbers, NumbersOwner } from './last-numbers'
import type { LiveDesk } from './live-desk-type'
import { measuredOnce, type ownNumbers } from './own-numbers'
import { ownOfPlayed, stageOf } from './own-of-played'
import type { Played } from './played'

/** The person as far as the app knows, for their numbers and for what they copy. */
export function personNow(of: {
  readonly desk: Pick<LiveDesk, 'own' | 'state' | 'who'>
  readonly pieces: () => Promise<readonly WornPiece[]>
  readonly played: () => Promise<Played>
  /** Another one for each build on the screens. */
  readonly buildId: () => number
  readonly measure: ReturnType<typeof ownNumbers>
  readonly measureWith: ReturnType<typeof ownNumbers>
  /** Somebody else's numbers may be in the engine now. */
  readonly measured: () => void
  readonly last: Pick<LastNumbers, 'of' | 'keep'>
}) {
  const { desk, pieces, played, buildId, last } = of
  const measure = measuredOnce(of.measure)
  const measureWith = measuredOnce(of.measureWith)
  /** Null while it is not known which character it is. */
  const ownerNow = ({ kept, saved }: Played, worn: readonly WornPiece[]): NumbersOwner | null => {
    const who = desk.who()
    return who.is === 'character' && kept && saved
      ? { character: who.key, build: `${kept.id}/${kept.broughtAt}`, xml: saved.xml, pieces: worn }
      : null
  }
  return {
    async numbers(weaponSet: WeaponSet = 1): Promise<OwnNumbers> {
      const mine = buildId()
      const now = await played()
      const { kept, saved } = now
      // Last, so that they are of the same character as the level and the points.
      const worn = await pieces()
      const own = desk.own()
      const owner = ownerNow(now, worn)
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
      if (mine !== buildId()) {
        return { status: 'not-calculated', reason: 'replaced' }
      }
      const who = desk.who()
      // Not what the person had erased, or stopped following, meanwhile.
      const isStill = desk.state().on && who.is === 'character' && who.key === owner?.character
      if (found.status === 'calculated' && isStill) {
        last.keep(owner, weaponSet, found).catch((error: NodeJS.ErrnoException) => {
          console.error('[poe2] the last numbers were not kept', error.code ?? error)
        })
      }
      return found
    },
    async numbersWith({ slot, weaponSet, itemSetId }: GoalPlace): Promise<OwnNumbers> {
      const mine = buildId()
      const { kept, saved } = await played()
      const worn = await pieces()
      const own = desk.own()
      const place = OWN_SLOTS.find((one) => one === fileSlot({ weaponSet }, slot))
      const goal = saved?.build.sets.items.find(({ id }) => id === itemSetId)?.slots[place ?? '']
      const text = saved?.xml && goal ? itemTextIn(saved.xml, goal.id) : null
      if (!own || !kept || !saved || !place || text === null) {
        return { status: 'not-calculated', reason: 'not-known' }
      }
      const found = await measureWith(
        `${kept.id}/${mine}`,
        { ...stageOf(saved.build, own.level), weaponSet },
        {
          ...own,
          pieces: [...worn.filter((piece) => piece.slot !== place), { slot: place, text }]
        },
        kept.current ? null : saved.xml
      )
      of.measured()
      if (mine !== buildId()) {
        return { status: 'not-calculated', reason: 'replaced' }
      }
      // Without the very piece, it would tell of an empty place.
      return found.status === 'calculated' && found.unread.includes(place)
        ? { status: 'not-calculated', reason: 'engine-error' }
        : found
    },
    /** Those of the last time, only while the build, the character and the pieces are the same. */
    async lastNumbers(weaponSet: WeaponSet): Promise<LastOwnNumbers | null> {
      const now = await played()
      const worn = await pieces()
      const owner = desk.state().on ? ownerNow(now, worn) : null
      return owner && last.of(owner, weaponSet)
    },
    ownOf: ownOfPlayed(desk, pieces)
  }
}
