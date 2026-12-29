import { STAT_LIST } from '../price-proof/trade-stat-texts.test-support'
import { addPortuguese, shapeOf, type Mod } from './game-data.test-support'

/** What Path of Building does not have. The sentences are those of the official site's own lists in both
 *  languages; how far each number goes is invented. */
type Row = readonly [type: 'Prefix' | 'Suffix', english: string, portuguese: string]
const ABYSS: readonly Row[] = [
  [
    'Suffix',
    'Abysses in Map have (15-30)% increased chance to lead to an Abyssal Depths',
    'Abismos no mapa têm uma chance aumentada em {0}% de levar a uma Profundeza Abissal'
  ],
  [
    'Suffix',
    'Abysses in Map spawn (10-25)% increased Monsters',
    'Abismos no mapa têm a geração de monstros aumentada em {0}%'
  ]
]
const BREACH: readonly Row[] = [
  [
    'Suffix',
    'Breaches in Map have (5-15)% increased Pack Size',
    'Fendas no mapa têm o tamanho dos grupos aumentado em {0}%'
  ],
  [
    'Suffix',
    'Breaches in Map spawn an additional Rare Monster',
    'Fendas no mapa geram 1 monstro raro adicional'
  ]
]
const DELIRIUM: readonly Row[] = [
  [
    'Suffix',
    'Delirium Monsters in Map have (8-20)% increased Pack Size',
    'Monstros de Delírio no mapa têm o tamanho de grupos aumentado em {0}%'
  ],
  [
    'Suffix',
    'Delirium Fog in Map dissipates (10-30)% faster',
    'A névoa de Delírio no mapa se dissipa {0}% mais rápido'
  ]
]
const RITUAL: readonly Row[] = [
  [
    'Suffix',
    'Ritual Favours in Map have (15-40)% increased chance to be Omens',
    'Favores ritualísticos no mapa têm uma chance aumentada em {0}% de serem Presságios'
  ],
  [
    'Suffix',
    'Monsters Sacrificed at Ritual Altars in Map grant (10-25)% increased Tribute',
    'Monstros sacrificados em Altares Ritualísticos no mapa concedem {0}% a mais de tributo'
  ]
]
const ANY_TABLET: readonly Row[] = [
  [
    'Prefix',
    '(3-12)% increased Quantity of Items found in Map',
    'Quantidade de itens encontrados no mapa aumentada em {0}%'
  ],
  ['Prefix', '(3-9)% increased Pack Size in Map', 'Tamanho de grupos do mapa aumentado em {0}%'],
  [
    'Prefix',
    '(6-20)% increased Rarity of Items found in Map',
    'Raridade de itens encontrados no mapa aumentada em {0}%'
  ],
  [
    'Prefix',
    '(5-15)% increased Experience gain in Map',
    'Ganho de experiência no mapa aumentado em {0}%'
  ],
  ['Prefix', '(10-30)% increased Gold found in Map', 'Ouro encontrado no mapa aumentado em {0}%'],
  [
    'Suffix',
    'Area has (5-12)% chance to contain a Shrine',
    'Área tem {0}% de chance de conter um altar'
  ],
  [
    'Suffix',
    'Area has (5-12)% chance to contain a Strongbox',
    'Área tem {0}% de chance de conter uma caixa-forte'
  ]
]
export const TABLETS = [
  { base: 'Abyss Tablet', pt: 'Tábua do Abismo', gives: 'Adds Abysses to a Map', rows: ABYSS },
  {
    base: 'Breach Tablet',
    pt: 'Tábua da Fenda',
    gives: 'Adds an Otherworldy Breach to a Map',
    rows: BREACH
  },
  {
    base: 'Delirium Tablet',
    pt: 'Tábua do Delírio',
    gives: 'Adds a Mirror of Delirium to a Map',
    rows: DELIRIUM
  },
  {
    base: 'Ritual Tablet',
    pt: 'Tábua do Ritual',
    gives: 'Adds Ritual Altars to a Map',
    rows: RITUAL
  }
] as const
const WAYSTONE: readonly Row[] = [
  [
    'Prefix',
    'Monsters deal (15-30)% of Damage as Extra Cold',
    'Monstros causam {0}% do dano como dano de frio adicional'
  ],
  [
    'Prefix',
    'Monsters deal (15-30)% of Damage as Extra Fire',
    'Monstros causam {0}% do dano como dano de fogo adicional'
  ],
  [
    'Prefix',
    'Monsters have (20-40)% increased Area of Effect',
    'Monstros têm a área de efeito aumentada em {0}%'
  ],
  [
    'Prefix',
    'Monsters have (30-60)% increased Stun Threshold',
    'Monstros têm a resistência-limite a atordoamento aumentada em {0}%'
  ],
  [
    'Suffix',
    'Monsters have (30-50)% increased Stun Buildup',
    'Monstros têm o acúmulo de atordoamento aumentado em {0}%'
  ],
  ['Suffix', 'Area has patches of Shocked Ground', 'Área tem trechos de chão eletrificado'],
  ['Suffix', 'Area has patches of Chilled Ground', 'Área tem trechos de chão congelado']
]
const RELIC: readonly Row[] = [
  ['Prefix', '(5-14)% increased maximum Honour', 'Honra máxima aumentada em {0}%'],
  ['Prefix', '(4-12)% increased Honour restored', 'Restauração de Honra aumentada em {0}%'],
  [
    'Prefix',
    '(5-12)% increased quantity of Keys dropped by Monsters',
    'Quantidade de chaves largadas por monstros aumentada em {0}%'
  ],
  ['Suffix', '+(5-15)% to Honour Resistance', '{0:+}% à Resistência da Honra'],
  [
    'Suffix',
    '(4-10)% chance to Avoid gaining an Affliction',
    '{0}% de chance de evitar receber uma aflição'
  ],
  [
    'Suffix',
    'Gain (20-60) Sacred Water at the start of the Trial',
    'Ganha {0} de Água Sagrada no início da Provação'
  ]
]
export const RELICS = [
  { base: 'Urn Relic', pt: 'Relíquia Urna' },
  { base: 'Vase Relic', pt: 'Relíquia Vaso' },
  { base: 'Seal Relic', pt: 'Relíquia Selo' }
] as const

const holed = (english: string): string =>
  english.replace(/\+\([^)]*\)/, '{0:+}').replace(/\([^)]*\)/, '{0}')
const idOf = (english: string, kind: string): string => {
  const shape = shapeOf(english)
  const found = STAT_LIST.find(
    ([id, said]) => id.startsWith(`${kind}.`) && shapeOf(said.replace(/ \([\w ]+\)$/, '')) === shape
  )
  if (!found) {
    throw new Error(`The site has no ${english}`)
  }
  return found[0].slice(kind.length + 1)
}
const mods = (rows: readonly Row[], kind = 'explicit'): readonly Mod[] =>
  rows.map(([type, text], at) => ({
    id: `${kind} ${text}`,
    file: 'Item',
    type,
    affix: type === 'Prefix' ? `Pretend${at}` : `of Pretending${at}`,
    lines: [{ text, stat: idOf(text, kind) }],
    family: shapeOf(text),
    group: text,
    level: 1,
    tags: [],
    on: []
  }))
addPortuguese(
  [ABYSS, BREACH, DELIRIUM, RITUAL, ANY_TABLET, WAYSTONE, RELIC]
    .flat()
    .map(([, english, said]) => [said, holed(english)])
)
export const TABLET_MODS = new Map(
  TABLETS.map(({ base, rows }) => [base as string, mods([...ANY_TABLET, ...rows])])
)
export const WAYSTONE_MODS = mods(WAYSTONE)
export const RELIC_MODS = mods(RELIC, 'sanctum')
export const idOfImplicit = (english: string): string =>
  STAT_LIST.find(([id, said]) => id.startsWith('implicit.') && said.startsWith(english))?.[0] ?? ''
