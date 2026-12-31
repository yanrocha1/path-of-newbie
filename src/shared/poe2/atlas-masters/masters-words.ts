import type { MasterId } from './atlas-masters'

type InTwo = { readonly pt: string; readonly en: string }

/** Why to free this one, in one line. Never which is the best: the guides disagree. */
export const MASTER_LINE: Readonly<Record<MasterId, InTwo>> = {
  hilda: {
    pt: 'Libere primeiro: é a mais rápida. Boa com poucos modificadores.',
    en: 'Free this one first: it is the fastest. Good with few modifiers.'
  },
  doryani: {
    pt: 'Para quem morre muito: a primeira opção dá uma vida a mais.',
    en: 'For who dies a lot: the first option gives one more life.'
  },
  jado: {
    pt: 'Para achar mais coisas no mapa.',
    en: 'To find more things in the map.'
  }
}

/** By the id of the option: why it is among the four. */
export const OPTION_WHY: Readonly<Record<number, InTwo>> = {
  101: {
    pt: 'Às vezes o chefe fica poderoso, e esse costuma soltar Pedra-guia melhor.',
    en: 'Sometimes the boss is a powerful one, which often drops a better Waystone.'
  },
  102: {
    pt: 'Mais monstros raros no mapa, e mais fortes.',
    en: 'More rare monsters in the map, and stronger ones.'
  },
  108: {
    pt: 'Fortalece as Tábuas. Boa com três tipos diferentes.',
    en: 'Strengthens Tablets. Good with three different types.'
  },
  110: {
    pt: 'Pode trocar monstro raro por chefe. Perigosa com build fraca.',
    en: 'May trade a rare monster for a boss. Dangerous for a weak build.'
  },
  201: {
    pt: 'Uma vida a mais no mapa.',
    en: 'One more life in the map.'
  },
  203: {
    pt: 'Cada modificador do mapa melhora os itens e fortalece os monstros.',
    en: 'Each modifier of the map gives better items and stronger monsters.'
  },
  204: {
    pt: 'Fortalece a Pedra-guia: mais ganho e mais perigo.',
    en: 'Strengthens the Waystone: more gain and more danger.'
  },
  205: {
    pt: 'Monstros um nível acima.',
    en: 'Monsters one level higher.'
  },
  302: {
    pt: 'Chefe poderoso solta um item único a mais.',
    en: 'A powerful boss drops one more unique item.'
  },
  307: {
    pt: 'Fortalece as Tábuas, na sorte. Melhor com três iguais.',
    en: 'Strengthens Tablets, by luck. Best with three of the same.'
  },
  308: {
    pt: 'Mais chance de conteúdo extra no mapa.',
    en: 'More chance of extra content in the map.'
  },
  310: {
    pt: 'Mais itens excepcionais no chão.',
    en: 'More exceptional items on the ground.'
  }
}
