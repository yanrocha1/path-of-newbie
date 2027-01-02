// An invented person with good, middling and bad pieces, one empty place and two sets of weapons.
import type { Poe2LineRole, Poe2PieceWish, Poe2WishGain } from '../../../../shared/poe2/engine'
import type { PieceReport } from '../../../../shared/poe2/improve'
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import type { TradeQuery } from '../../../../shared/poe2/trade/trade-link'

type Given = readonly [kind: string, plural: string, name: string, base: string, ...lines: string[]]
const GIVEN: Readonly<Record<string, Given>> = {
  'Weapon 1': [
    'wand',
    'Wands',
    'Dusk Branch',
    'Attuned Wand',
    '74% increased Chaos Damage',
    '+3 to Level of all Chaos Spell Skills',
    '12% increased Cast Speed'
  ],
  'Weapon 2': [
    'focus',
    'Foci',
    'Vortex Song',
    'Oracular Focus',
    '+48 to maximum Energy Shield',
    '+21 to Intelligence'
  ],
  Helmet: [
    'helmet',
    'Helmets',
    'Gloom Crown',
    'Magus Tiara',
    '+62 to maximum Life',
    '+38% to Fire Resistance',
    '+41 to maximum Energy Shield'
  ],
  Amulet: [
    'amulet',
    'Amulets',
    'Oath Charm',
    'Solar Amulet',
    '+28% increased Spell Damage',
    '+44 to maximum Life',
    '+19 to Strength'
  ],
  'Body Armour': [
    'body',
    'Body Armours',
    'Ash Shroud',
    'Altar Robe',
    '+41 to maximum Life',
    '+12% to Cold Resistance'
  ],
  'Ring 1': [
    'ring',
    'Rings',
    'Old Loop',
    'Sapphire Ring',
    '+36 to maximum Life',
    '+27% to Lightning Resistance',
    '+31% to Cold Resistance'
  ],
  'Ring 2': [
    'ring',
    'Rings',
    'Grim Loop',
    'Sapphire Ring',
    '+9% to Lightning Resistance',
    '+14 to Strength'
  ],
  Gloves: [
    'gloves',
    'Gloves',
    'Pale Grip',
    'Adorned Gloves',
    '+52 to maximum Life',
    '+24% to Fire Resistance',
    '9% increased Cast Speed'
  ],
  Boots: [
    'boots',
    'Boots',
    'Dusk Trail',
    'Elaborate Sandals',
    '10% increased Movement Speed',
    '+33 to maximum Life'
  ],
  'Weapon 1 Swap': [
    'wand',
    'Wands',
    'Grave Song',
    'Bone Wand',
    '38% increased Spell Damage',
    '+18 to Intelligence'
  ]
}
const KEPT_OPEN = new Set(['Body Armour', 'Gloves'])
const textOf = (slot: string, [, plural, name, base, ...lines]: Given): string =>
  [
    `Item Class: ${plural}`,
    'Rarity: Rare',
    name,
    base,
    '--------',
    ...(/Helmet|Body|Gloves|Boots|Weapon/.test(slot) ? ['Quality: +20% (augmented)'] : []),
    ...(KEPT_OPEN.has(slot) ? ['Sockets: S'] : []),
    '--------',
    'Item Level: 40',
    '--------',
    ...lines
  ].join('\n')
const JEWEL = (name: string, ...lines: string[]): string =>
  [
    'Item Class: Jewels',
    'Rarity: Rare',
    name,
    'Sapphire',
    '--------',
    'Item Level: 40',
    '--------',
    ...lines
  ].join('\n')

/** Sockets of the tree the person has: one with a jewel, two with nothing. */
export const SOCKETS = [21984, 26725, 28475] as const
const JEWEL_TEXT = JEWEL(
  'Rune Shard',
  '12% increased Chaos Damage',
  '8% increased maximum Energy Shield'
)

export const WORN_PIECES: OwnPieces = {
  ...NO_PIECES,
  jewels: [{ slot: `Jewel ${SOCKETS[0]}`, text: JEWEL_TEXT }],
  worn: Object.entries(GIVEN).map(
    ([slot, given]) =>
      ({
        slot,
        kind: given[0],
        name: given[2],
        base: given[3],
        rarity: 'rare',
        text: textOf(slot, given)
      }) as OwnPieces['worn'][number]
  ),
  bare: ['Belt', 'Weapon 2 Swap'],
  everyone: 10
}

const damage = (by: number): Poe2WishGain => ({ is: 'share', what: 'damage', minion: false, by })
const number = (
  what: 'life' | 'shield' | 'fire' | 'cold' | 'lightning' | 'moveSpeed',
  by: number,
  short: number | null = null
): Poe2WishGain => ({ is: 'number', what: [what], minion: false, by, short })
const holds = (line: string, gives: Poe2WishGain, worth: number): Poe2LineRole => ({
  line,
  is: 'holds',
  gives,
  worth
})
const weak = (line: string): Poe2LineRole => ({ line, is: 'weak', gives: null, worth: 0 })
const small = (line: string, gives: Poe2WishGain, usual: string): Poe2LineRole => ({
  line,
  is: 'weak',
  gives,
  usual,
  worth: 0.02
})
const spare = (line: string): Poe2LineRole => ({ line, is: 'spare', gives: null, worth: 0 })
const silent = (line: string): Poe2LineRole => ({ line, is: 'silent', gives: null, worth: 0 })
const wish = (
  line: string,
  gain: Poe2WishGain,
  both: readonly [number, number],
  instead: string | null = null,
  better = false
): Poe2PieceWish => ({
  lines: [line],
  instead,
  better,
  gain,
  both: { damage: both[0], defence: both[1] }
})

export const SEARCH: TradeQuery = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: { rarity: { option: 'nonunique' } } } }
}
const report = (
  slot: string,
  status: PieceReport['status'],
  lines: readonly Poe2LineRole[],
  wishes: readonly Poe2PieceWish[] = [],
  free = 0
): PieceReport => ({
  slot,
  status,
  lines,
  wishes,
  free,
  search: status === 'wishes' ? SEARCH : null
})

export const RING_WISHES = [
  wish('+32% to Fire Resistance', number('fire', 17, 17), [0, 0.07]),
  wish('+58 to maximum Life', number('life', 58), [0, 0.045], '+14 to Strength')
]
export const REPORTS: readonly PieceReport[] = [
  report(
    'Weapon 1',
    'wishes',
    [
      holds('74% increased Chaos Damage', damage(0.19), 0.19),
      holds('+3 to Level of all Chaos Spell Skills', damage(0.31), 0.31),
      weak('12% increased Cast Speed')
    ],
    [wish('25% increased Cast Speed', damage(0.11), [0.11, 0], '12% increased Cast Speed', true)]
  ),
  report('Weapon 2', 'good', [
    holds('+48 to maximum Energy Shield', number('shield', 96), 0.06),
    silent('+21 to Intelligence')
  ]),
  report('Helmet', 'good', [
    holds('+62 to maximum Life', number('life', 62), 0.05),
    holds('+38% to Fire Resistance', number('fire', 38), 0.14),
    holds('+41 to maximum Energy Shield', number('shield', 82), 0.04)
  ]),
  report('Amulet', 'good', [
    holds('+28% increased Spell Damage', damage(0.09), 0.09),
    holds('+44 to maximum Life', number('life', 44), 0.03),
    silent('+19 to Strength')
  ]),
  report(
    'Body Armour',
    'wishes',
    [
      holds('+41 to maximum Life', number('life', 41), 0.03),
      holds('+12% to Cold Resistance', number('cold', 12), 0.04)
    ],
    [
      wish('+96 to maximum Life', number('life', 96), [0, 0.08], '+41 to maximum Life', true),
      wish('64% increased Energy Shield', number('shield', 121), [0, 0.07])
    ],
    2
  ),
  report('Ring 1', 'good', [
    holds('+36 to maximum Life', number('life', 36), 0.03),
    holds('+27% to Lightning Resistance', number('lightning', 27), 0.09),
    spare('+31% to Cold Resistance')
  ]),
  report(
    'Ring 2',
    'wishes',
    [
      small('+9% to Lightning Resistance', number('lightning', 9), '+28% to Lightning Resistance'),
      silent('+14 to Strength')
    ],
    RING_WISHES,
    2
  ),
  report('Gloves', 'good', [
    holds('+52 to maximum Life', number('life', 52), 0.04),
    holds('+24% to Fire Resistance', number('fire', 24), 0.08),
    holds('9% increased Cast Speed', damage(0.05), 0.05)
  ]),
  report(
    'Boots',
    'wishes',
    [weak('10% increased Movement Speed'), holds('+33 to maximum Life', number('life', 33), 0.02)],
    [
      wish(
        '30% increased Movement Speed',
        number('moveSpeed', 0.2),
        [0, 0],
        '10% increased Movement Speed',
        true
      )
    ],
    1
  ),
  report(
    'Weapon 1 Swap',
    'wishes',
    [holds('38% increased Spell Damage', damage(0.12), 0.12), silent('+18 to Intelligence')],
    [wish('+3 to Level of all Chaos Spell Skills', damage(0.28), [0.28, 0])],
    2
  ),
  report('Jewel 21984', 'good', [holds('12% increased Chaos Damage', damage(0.03), 0.03)])
]
