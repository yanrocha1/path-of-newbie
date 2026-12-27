import type {
  Poe2PieceWish,
  Poe2PieceWishes,
  Poe2WishesOfPiece
} from '../../../../shared/poe2/engine'

const wish = (line: string, gain: Poe2PieceWish['gain'], more: Partial<Poe2PieceWish> = {}) => ({
  lines: [line],
  instead: null,
  better: false,
  gain,
  ...more
})
const wishes = (...all: readonly Poe2PieceWish[]): Poe2PieceWishes => ({
  status: 'wishes',
  wishes: all
})
const only = (status: Poe2PieceWishes['status']): Poe2PieceWishes => ({ status, wishes: [] })

/** What the engine would say of each place of the invented builds. */
const MADE_UP_WISHES: Readonly<Record<string, Poe2PieceWishes>> = {
  'Weapon 1': wishes(
    wish('87% increased Spell Damage', { is: 'share', what: 'damage', minion: false, by: 0.127 }),
    wish(
      '32% increased Cast Speed',
      { is: 'share', what: 'damage', minion: false, by: 0.031 },
      { instead: '28% increased Cast Speed', better: true }
    )
  ),
  Helmet: only('costs'),
  'Body Armour': only('unique'),
  Gloves: wishes(
    wish('+18 to Strength', { is: 'mend', what: 'str', missing: 16, left: 0 }),
    wish('+33% to Fire Resistance', {
      is: 'number',
      what: ['fire'],
      minion: false,
      by: 27,
      short: 27
    }),
    wish('+39 to maximum Energy Shield', {
      is: 'number',
      what: ['shield'],
      minion: false,
      by: 79,
      short: null
    })
  ),
  Boots: only('good'),
  'Ring 2': wishes(
    wish('+9% to all Elemental Resistances', {
      is: 'number',
      what: ['fire', 'lightning'],
      minion: false,
      by: 9,
      short: null
    })
  )
}
/** `own`: the name of the piece the person said they wear there. */
export const madeUpWishes = (slot: string, own: string | null = null): Poe2WishesOfPiece => ({
  ...(MADE_UP_WISHES[slot] ?? only('not-measured')),
  own:
    own === null
      ? null
      : { head: { name: own, base: null, kind: null, rarity: 'rare', unusable: false } }
})
