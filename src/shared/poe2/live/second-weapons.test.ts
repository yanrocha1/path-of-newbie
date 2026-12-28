import { expect, it } from 'vitest'
import type { CopiedKind } from '../copied-item'
import type { OwnSlot, SeenPiece } from './own-pieces'
import { placeToWear, type Held } from './own-places'
import { weaponsToPlace } from './second-weapons'

const MONK: Held = { 'Weapon 1': 'dagger', 'Weapon 1 Swap': 'quarterstaff' }
const at = (slot: OwnSlot, kind: CopiedKind): SeenPiece => ({
  slot,
  kind,
  name: kind,
  base: 'Invented',
  rarity: 'rare',
  text: kind
})
const staff = at('Weapon 1', 'quarterstaff')
const dagger = at('Weapon 1', 'dagger')

it.each<[string, SeenPiece[], SeenPiece[], Held, string | null]>([
  ['the staff kept in the first set goes', [staff], [], MONK, 'Weapon 1 > Weapon 1 Swap sure'],
  ['the staff the dagger took off is asked', [dagger], [staff], MONK, 'null > Weapon 1 Swap ask'],
  [
    'the dagger the staff took off waits for the staff to go',
    [staff],
    [dagger],
    MONK,
    'Weapon 1 > Weapon 1 Swap sure'
  ],
  [
    'and then is asked for the first set',
    [at('Weapon 1 Swap', 'quarterstaff')],
    [dagger],
    MONK,
    'null > Weapon 1 ask'
  ],
  [
    'a build silent on the first set is a doubt',
    [staff],
    [],
    { 'Weapon 1 Swap': 'quarterstaff' },
    'Weapon 1 > Weapon 1 Swap ask'
  ],
  ['a kind both sets ask for stays', [staff], [], { ...MONK, 'Weapon 1': 'quarterstaff' }, null],
  ['a kind neither asks for stays', [at('Weapon 1', 'bow')], [], MONK, null],
  ['a place already taken is left', [staff, at('Weapon 1 Swap', 'bow')], [], MONK, null],
  ['with nothing worn an old one is not brought up', [], [staff], MONK, null],
  ['a build without weapons says nothing', [staff], [dagger], {}, null],
  [
    'a mace and its shield go together',
    [at('Weapon 2', 'shield'), at('Weapon 1', 'mace')],
    [],
    { 'Weapon 1': 'dagger', 'Weapon 1 Swap': 'mace', 'Weapon 2 Swap': 'shield' },
    'Weapon 1 > Weapon 1 Swap, Weapon 2 > Weapon 2 Swap sure'
  ],
  [
    'a quiver whose bow has no place does not go either',
    [at('Weapon 1', 'bow'), at('Weapon 2', 'quiver'), at('Weapon 1 Swap', 'staff')],
    [],
    { 'Weapon 1': 'dagger', 'Weapon 1 Swap': 'bow', 'Weapon 2 Swap': 'quiver' },
    null
  ],
  [
    'asked for in the first set later, the one in the second is asked about',
    [at('Weapon 1 Swap', 'quarterstaff')],
    [],
    { 'Weapon 1': 'quarterstaff' },
    'Weapon 1 Swap > Weapon 1 ask'
  ],
  [
    'and changes places with the one that is there',
    [dagger, at('Weapon 1 Swap', 'quarterstaff')],
    [],
    { 'Weapon 1': 'quarterstaff', 'Weapon 1 Swap': 'dagger' },
    'Weapon 1 Swap > Weapon 1, Weapon 1 > Weapon 1 Swap ask'
  ],
  [
    'but not when nobody asks for that one elsewhere',
    [dagger, at('Weapon 1 Swap', 'quarterstaff')],
    [],
    { 'Weapon 1': 'quarterstaff' },
    null
  ],
  [
    'a shield is not put beside a staff',
    [at('Weapon 1', 'mace'), at('Weapon 2', 'shield'), at('Weapon 1 Swap', 'quarterstaff')],
    [],
    { 'Weapon 1': 'mace', 'Weapon 2': 'focus', 'Weapon 2 Swap': 'shield' },
    null
  ]
])('%s', (_what, worn, displaced, goal, said) => {
  const found = weaponsToPlace(worn, displaced, goal)
  const moves = found?.moves.map(({ from, to }) => `${from} > ${to}`).join(', ')
  expect(found && `${moves} ${found.isSure ? 'sure' : 'ask'}`).toBe(said)
})

it('puts a copied weapon straight in the only set that asks for its kind', () => {
  expect(placeToWear('quarterstaff', {}, null, MONK)).toBe('Weapon 1 Swap')
  expect(placeToWear('quarterstaff', { 'Weapon 1': 'dagger' }, 'Weapon 1', MONK)).toBe(
    'Weapon 1 Swap'
  )
  expect(placeToWear('dagger', { 'Weapon 1 Swap': 'quarterstaff' }, null, MONK)).toBe('Weapon 1')
})
