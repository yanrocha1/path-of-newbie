import { expect, it } from 'vitest'
import { spaceIn } from './worn-cells'

const piece = (itemClass: string, base: string, ...more: readonly string[]): string =>
  [`Item Class: ${itemClass}\nRarity: Rare\nRune Song\n${base}`, 'Item Level: 80', ...more].join(
    '\n--------\n'
  )

it('asks for quality only where it can still be given', () => {
  expect(spaceIn('Weapon 1', piece('Bows', 'Crude Bow')).quality).toBe(20)
  expect(spaceIn('Weapon 2', piece('Quivers', 'Broadhead Quiver')).quality).toBe(0)
  const helmet = piece('Helmets', 'Rusted Greathelm')
  expect(spaceIn('Helmet', helmet).quality).toBe(20)
  expect(spaceIn('Helmet', `${helmet}\n--------\nCorrupted`).quality).toBe(0)
  expect(spaceIn('Helmet', `${helmet}\n--------\nMirrored`).quality).toBe(0)
})
