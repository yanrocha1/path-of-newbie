import { expect, it } from 'vitest'
import type { CopiedKind } from '../copied-item'
import { placeToWear, placeUnknown, type Held } from './own-places'

const full = (kind: CopiedKind): Held => ({ 'Ring 1': kind, 'Ring 2': kind })

it.each<[string, CopiedKind, Held, string | null, string | null]>([
  ['the first ring', 'ring', {}, null, 'Ring 1'],
  ['the second ring', 'ring', { 'Ring 1': 'ring' }, 'Ring 1', 'Ring 2'],
  ['a third ring where it was compared', 'ring', full('ring'), 'Ring 2', 'Ring 2'],
  ['a third ring compared with neither', 'ring', full('ring'), null, 'Ring 1'],
  ['a staff in empty hands', 'staff', {}, null, 'Weapon 1'],
  ['a second staff over the first', 'staff', { 'Weapon 1': 'staff' }, 'Weapon 1', 'Weapon 1'],
  [
    'a third staff over the first, wherever it was compared',
    'staff',
    { 'Weapon 1': 'staff', 'Weapon 1 Swap': 'staff' },
    'Weapon 1 Swap',
    'Weapon 1'
  ],
  ['a staff over the focus of the other hand', 'staff', { 'Weapon 2': 'focus' }, null, 'Weapon 1'],
  ['a focus beside a wand', 'focus', { 'Weapon 1': 'wand' }, null, 'Weapon 2'],
  ['a quiver beside a bow', 'quiver', { 'Weapon 1': 'bow' }, null, 'Weapon 2'],
  [
    'a shield beside the mace, and not beside the staff',
    'shield',
    { 'Weapon 1': 'staff', 'Weapon 1 Swap': 'mace' },
    null,
    'Weapon 2 Swap'
  ],
  ['a second mace over the first', 'mace', { 'Weapon 1': 'mace' }, null, 'Weapon 1'],
  [
    'a third mace where it was compared',
    'mace',
    { 'Weapon 1': 'mace', 'Weapon 2': 'mace' },
    'Weapon 2',
    'Weapon 2'
  ],
  ['a helmet over the one there', 'helmet', { Helmet: 'helmet' }, 'Helmet', 'Helmet'],
  ['no jewel at all', 'jewel', {}, null, null]
])('keeps %s', (_what, kind, held, compared, place) => {
  expect(placeToWear(kind, held, compared)).toBe(place)
})

it.each<[string, CopiedKind, Held, Held, string]>([
  ['the second set', 'bow', { 'Weapon 1': 'staff' }, { 'Weapon 1 Swap': 'bow' }, 'Weapon 1 Swap'],
  ['the other hand', 'mace', { 'Weapon 1': 'mace' }, { 'Weapon 2': 'mace' }, 'Weapon 2'],
  ['the first set, still empty', 'bow', {}, { 'Weapon 1 Swap': 'bow' }, 'Weapon 1'],
  [
    'the first set, with the second taken',
    'bow',
    { 'Weapon 1': 'staff', 'Weapon 1 Swap': 'bow' },
    { 'Weapon 1 Swap': 'bow' },
    'Weapon 1'
  ],
  [
    'the first set, with another kind in the second',
    'staff',
    { 'Weapon 1': 'staff' },
    { 'Weapon 1 Swap': 'bow' },
    'Weapon 1'
  ]
])('goes by the weapons of the build: %s', (_what, kind, held, goal, place) => {
  expect(placeToWear(kind, held, null, goal)).toBe(place)
})

it.each<[string, CopiedKind, Held, ReturnType<typeof placeUnknown>]>([
  ['nothing kept', 'ring', {}, { slot: 'Ring 1', why: 'unknown' }],
  ['one of two rings kept', 'ring', { 'Ring 1': 'ring' }, { slot: 'Ring 2', why: 'unknown' }],
  ['both rings kept', 'ring', full('ring'), null],
  // The second set is not one everybody uses.
  ['the weapon of the first set kept', 'staff', { 'Weapon 1': 'staff' }, null],
  ['both hands taken', 'focus', { 'Weapon 1': 'staff' }, { slot: 'Weapon 2', why: 'hands' }],
  ['one hand taken', 'focus', { 'Weapon 1': 'wand' }, { slot: 'Weapon 2', why: 'unknown' }]
])('with %s, says which place it does not know', (_what, kind, held, unknown) => {
  expect(placeUnknown(kind, held)).toEqual(unknown)
})
