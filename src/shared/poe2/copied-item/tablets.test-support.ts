// Invented tablets, in every state one comes in.
import { inEnglish, inPortuguese, item, type Both } from './game-text.test-support'

const TABLET_USE = {
  en: 'Can be used in a personal Map Device to add modifiers to a Map.',
  pt: 'Pode ser usada em um Dispositivo de Mapas pessoal para adicionar modificadores a um mapa.'
}
const ABYSS = {
  en: ['Adds Abysses to a Map (implicit)', '10 uses remaining (implicit)'],
  pt: ['Adiciona Abismos a um mapa (implicit)', 'Restam 10 utilizações (implicit)']
}
const RICH = {
  en: ['18% increased Quantity of Items found in Map', '30% increased Gold found in Map'],
  pt: [
    'Quantidade de itens encontrados no mapa aumentada em 18%',
    'Ouro encontrado no mapa aumentado em 30%'
  ]
}

export const TABLETS = {
  normal: {
    en: item(inEnglish('Tablet', 'Normal', 'Abyss Tablet'), ['Item Level: 79'], ABYSS.en, [
      TABLET_USE.en
    ]),
    pt: item(inPortuguese('Tábua', 'Normal', 'Tábua do Abismo'), ['Nível do Item: 79'], ABYSS.pt, [
      TABLET_USE.pt
    ])
  },
  magic: {
    en: item(
      inEnglish('Tablet', 'Magic', 'Brimming Abyss Tablet of Hoarding'),
      ['Item Level: 79'],
      ABYSS.en,
      RICH.en,
      [TABLET_USE.en]
    ),
    pt: item(
      inPortuguese('Tábua', 'Mágico', 'Tábua do Abismo Transbordante do Acúmulo'),
      ['Nível do Item: 79'],
      ABYSS.pt,
      RICH.pt,
      [TABLET_USE.pt]
    )
  },
  rare: {
    en: item(
      inEnglish('Tablet', 'Rare', 'Pretend Chart', 'Abyss Tablet'),
      ['Item Level: 80'],
      ABYSS.en,
      [...RICH.en, '12% increased Pack Size in Map'],
      [TABLET_USE.en]
    ),
    pt: item(
      inPortuguese('Tábua', 'Raro', 'Carta Inventada', 'Tábua do Abismo'),
      ['Nível do Item: 80'],
      ABYSS.pt,
      [...RICH.pt, 'Tamanho de grupos do mapa aumentado em 12%'],
      [TABLET_USE.pt]
    )
  },
  unique: {
    en: item(
      inEnglish('Tablet', 'Unique', 'Invented Oath', 'Abyss Tablet'),
      ['Item Level: 80'],
      ABYSS.en,
      ['15% increased Pack Size in Map'],
      ['A made-up line of a story.'],
      [TABLET_USE.en]
    ),
    pt: item(
      inPortuguese('Tábua', 'Único', 'Juramento Inventado', 'Tábua do Abismo'),
      ['Nível do Item: 80'],
      ABYSS.pt,
      RICH.pt.slice(0, 1),
      [TABLET_USE.pt]
    )
  },
  unidentified: {
    en: item(
      inEnglish('Tablet', 'Magic', 'Abyss Tablet'),
      ['Item Level: 79'],
      ABYSS.en,
      ['Unidentified'],
      [TABLET_USE.en]
    ),
    pt: item(
      inPortuguese('Tábua', 'Mágico', 'Tábua do Abismo'),
      ['Nível do Item: 79'],
      ABYSS.pt,
      ['Sem Identificação'],
      [TABLET_USE.pt]
    )
  },
  corrupted: {
    en: item(
      inEnglish('Tablet', 'Rare', 'Pretend Chart', 'Abyss Tablet'),
      ['Item Level: 80'],
      ['Adds Abysses to a Map (implicit)', '1 use remaining (implicit)'],
      RICH.en,
      [TABLET_USE.en],
      ['Corrupted']
    ),
    pt: item(
      inPortuguese('Tábua', 'Raro', 'Carta Inventada', 'Tábua do Abismo'),
      ['Nível do Item: 80'],
      ['Adiciona Abismos a um mapa (implicit)', 'Resta 1 utilização (implicit)'],
      RICH.pt,
      [TABLET_USE.pt],
      ['Corrompido']
    )
  }
} as const satisfies Record<string, Both>
