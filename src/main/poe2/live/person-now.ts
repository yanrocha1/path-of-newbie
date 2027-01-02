import type { Poe2Attributes } from '../../../shared/poe2/engine'
import { fileSlot } from '../../../shared/poe2/build/build-view'
import { withBonuses, type FoundBonuses } from '../../../shared/poe2/leveling/match-game'
import {
  OWN_SLOTS,
  type GoalPlace,
  type LastOwnNumbers,
  type OwnNumbers,
  type WeaponSet,
  type WornPiece
} from '../../../shared/poe2/live'
import { withHeraldPace } from '../engine/herald-pace'
import { itemTextIn } from '../build/item-text'
import type { LastNumbers, NumbersOwner } from './last-numbers'
import type { LiveDesk } from './live-desk-type'
import { measuredOnce, type ownNumbers } from './own-numbers'
import { asRead, saidWith, type ownAttributes } from './own-attributes'
import { ownOfPlayed, stageOf } from './own-of-played'
import type { Played } from './played'
import { rewardsKnown, type RewardsOf } from './rewards-known'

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
  /** The attributes each one read in the game. */
  readonly attributes: Pick<ReturnType<typeof ownAttributes>, 'of' | 'say'>
  readonly rewardsOf?: RewardsOf
}) {
  const { desk, pieces, played, buildId, last, attributes } = of
  const { rewardsOf = rewardsKnown(desk.state) } = of
  const saidNow = async () => {
    const who = desk.who()
    const own = desk.own()
    return who.is === 'character' && own ? attributes.of(who.key, own.taken, own.points) : null
  }
  const measure = measuredOnce(of.measure)
  const measureWith = measuredOnce(of.measureWith)
  /** Null while it is not known which character it is. */
  const ownerNow = (
    { kept, saved }: Played,
    worn: readonly WornPiece[],
    { said, rewards }: Pick<NumbersOwner, 'said' | 'rewards'>
  ): NumbersOwner | null => {
    const who = desk.who()
    return who.is === 'character' && kept && saved
      ? {
          character: who.key,
          build: `${kept.id}/${kept.broughtAt}`,
          xml: saved.xml && withHeraldPace(saved.xml, kept.herald),
          pieces: worn,
          said,
          rewards
        }
      : null
  }
  const allNow = async () => {
    const now = await played()
    const read = await saidNow()
    const rewardsNow = await rewardsOf(now)
    // Last, so that they are of the same character as the level and the points.
    const worn = await pieces()
    const own = desk.own()
    const rewards = rewardsNow()
    return { now, worn, own, rewards, read, said: saidWith(read, rewards) }
  }
  const book = {
    async numbers(weaponSet: WeaponSet = 1): Promise<OwnNumbers> {
      const mine = buildId()
      const { now, worn, own, rewards, said } = await allNow()
      const { kept, saved } = now
      const owner = ownerNow(now, worn, { said, rewards })
      if (!own || !kept || !saved) {
        return { status: 'not-calculated', reason: 'not-known' }
      }
      const found = await measure(
        `${kept.id}/${mine}`,
        { ...stageOf(saved.build, own.level), weaponSet },
        { ...own, pieces: worn, said, rewards },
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
      const { now, worn, own, rewards, said } = await allNow()
      const { kept, saved } = now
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
          said,
          rewards,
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
    /** With other bonuses of the campaign than the known ones, and with the attributes they read in the
     *  game, `fixed` being what the app adds up of each. Nothing of it is kept. */
    async numbersIf(
      found: FoundBonuses,
      weaponSet: WeaponSet,
      typed: { readonly said: Poe2Attributes; readonly fixed: Poe2Attributes } | null = null
    ): Promise<OwnNumbers> {
      const mine = buildId()
      const { now, worn, own, rewards: known, read } = await allNow()
      const { kept, saved } = now
      if (!own || !kept || !saved) {
        return { status: 'not-calculated', reason: 'not-known' }
      }
      const rewards = withBonuses(known, found)
      const attributesRead = typed
        ? asRead(typed.said, { ...own, fixed: typed.fixed, rewards: known })
        : read
      const said = saidWith(attributesRead, rewards)
      const numbers = await measureWith(
        `${kept.id}/${mine}`,
        { ...stageOf(saved.build, own.level), weaponSet },
        { ...own, pieces: worn, said, rewards },
        kept.current ? null : saved.xml
      )
      of.measured()
      return mine === buildId() ? numbers : { status: 'not-calculated', reason: 'replaced' }
    },
    /** Those of the last time, only while the build, the character and the pieces are the same. */
    async lastNumbers(weaponSet: WeaponSet): Promise<LastOwnNumbers | null> {
      const { now, worn, rewards, said } = await allNow()
      const owner = desk.state().on ? ownerNow(now, worn, { said, rewards }) : null
      return owner && last.of(owner, weaponSet)
    },
    /** What the game shows now, against what the app adds up now. */
    async sayAttributes(
      said: Poe2Attributes | null,
      character: string | null,
      /** The weapons they were read with. */
      weaponSet: WeaponSet = 1
    ): Promise<boolean> {
      const isTheirs = (): boolean => {
        const who = desk.who()
        return who.is === 'character' && who.key === character
      }
      const own = desk.own()
      if (character === null || !isTheirs() || !own) {
        return false
      }
      const found = said ? await book.numbers(weaponSet) : null
      const fixed = found?.status === 'calculated' ? found.attributes?.fixed : null
      const now = desk.own()
      // Another point meanwhile, and the sum is of somebody else.
      if (!isTheirs() || now?.taken.join() !== own.taken.join() || (said && !fixed)) {
        return false
      }
      const rewards = await rewardsOf(await played())
      await attributes.say(character, said, {
        rewards: rewards(),
        fixed: fixed ?? { str: 0, dex: 0, int: 0 },
        taken: own.taken,
        points: own.points,
        level: own.level
      })
      return true
    },
    ownOf: ownOfPlayed(desk, pieces, saidNow, rewardsOf)
  }
  return book
}
