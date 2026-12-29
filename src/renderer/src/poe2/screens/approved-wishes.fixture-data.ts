import type { Poe2PieceWish } from '../../../../shared/poe2/engine'

const share = (by: number) => ({ is: 'share' as const, what: 'damage' as const, minion: false, by })
const number = (
  what: 'fire' | 'life' | 'shield' | 'moveSpeed',
  by: number,
  short: number | null = null
) => ({
  is: 'number' as const,
  what: [what],
  minion: false,
  by,
  short
})
const wish = (line: string, gain: Poe2PieceWish['gain'], instead: string | null = null) => ({
  lines: [line],
  instead,
  better: false,
  gain
})
/** What the engine would say to look for in each piece the build changes. */
export const APPROVED_WISHES: Readonly<Record<string, readonly Poe2PieceWish[]>> = {
  'Weapon 1': [
    wish('+3 to Level of all Chaos Spell Skills', share(0.3301), '12% increased Cast Speed'),
    {
      ...wish('60% increased Chaos Damage', share(0.08), '41% increased Chaos Damage'),
      better: true
    }
  ],
  'Ring 2': [wish('+17% to Fire Resistance', number('fire', 17, 17))],
  Helmet: [wish('+96 to maximum Life', number('life', 96))],
  'Body Armour': [wish('+140 to maximum Energy Shield', number('shield', 140))],
  Boots: [
    wish('30% increased Movement Speed', number('moveSpeed', 0.2), '10% increased Movement Speed')
  ]
}
