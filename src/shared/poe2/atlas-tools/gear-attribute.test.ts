import { expect, it } from 'vitest'
import type { Poe2Build, Poe2ItemHeader } from '../build'
import { gearAttribute } from './gear-attribute'

const wearing = (slots: Record<string, Poe2ItemHeader>): Poe2Build =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the worn pieces are read.
  ({
    sets: {
      activeItemSetId: '1',
      items: [
        {
          id: '1',
          slots: Object.fromEntries(
            Object.entries(slots).map(([slot, header]) => [slot, { header }])
          )
        }
      ]
    }
  }) as unknown as Poe2Build

it('goes by what most of the worn pieces are of, and says nothing on a tie or without a build', () => {
  const [str, dex, both] = [{ armour: 900 }, { evasion: 40 }, { evasion: 40, energyShield: 30 }]
  expect(gearAttribute(wearing({ 'Body Armour': str, Boots: dex, Gloves: dex }))).toBe('dexterity')
  expect(gearAttribute(wearing({ Helmet: both, Boots: dex }))).toBe('dexterity')
  expect(gearAttribute(wearing({ Helmet: str, Boots: dex, 'Weapon 2 Swap': dex }))).toBeNull()
  expect(gearAttribute(wearing({ 'Ring 1': {} }))).toBeNull()
  expect(gearAttribute(null)).toBeNull()
})
