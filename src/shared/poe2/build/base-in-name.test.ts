import { expect, it } from 'vitest'
import { officialBase } from './game-names'

it.each([
  // The affix and the beginning of the base make the name of another piece.
  ['Heavy Crown Mace of the Fox', 'Crown Mace'],
  ['Heavy Plate Piercer', 'Plate Piercer'],
  ['Mnemonic Ring Mail', 'Ring Mail'],
  ['Heavy Crude Bow of the Fox', 'Crude Bow'],
  ['Sapphire Ring of the Fox', 'Sapphire Ring'],
  ['Heartwood Shortbow', 'Heartwood Shortbow'],
  ['Shortbow of the Ruby', 'Shortbow'],
  ['Elmo Inventado', null]
])('finds in %j the base %s', (written, base) => {
  expect(officialBase(written)).toBe(base)
})
