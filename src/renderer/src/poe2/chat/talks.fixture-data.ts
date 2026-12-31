// What was said in each conversation of the pictures. Everything here is invented.
import type { Poe2Language } from '../preferences/saved-preferences'
import type { Said } from './pretend-page.fixture-data'

export type Talk = { label: string; character: string; said: readonly Said[] }

export const TALKS: Record<Poe2Language, Record<string, Talk>> = {
  pt: {
    general: {
      label: 'O que é uma build?',
      character: '',
      said: [
        ['person', 'O que é uma build?'],
        ['ai', 'É o conjunto de escolhas do personagem: itens, skills e pontos.']
      ]
    },
    monk: {
      label: 'Resistência a dano de frio do monge',
      character: 'Invoker · Nível 61',
      said: [
        ['person', 'Minha resistência a dano de frio está baixa?'],
        ['ai', 'Está em 41%. O limite comum é 75%, então vale procurar um anel que ajude.']
      ]
    },
    older: {
      label: 'Primeiras armas',
      character: 'Infernalist · Nível 12',
      said: [
        ['person', 'Qual arma eu uso no começo?'],
        ['ai', 'Um cajado simples com dano mágico já serve até o nível 20.']
      ]
    },
    witch: {
      label: 'Plano para mais dano',
      character: 'Infernalist · Nível 42',
      said: [
        ['person', 'Quero mais dano sem perder vida. Lembre que eu não uso duas mãos.'],
        [
          'ai',
          'Anotado: **nada de arma de duas mãos**. O plano tem três passos:\n\n1. Trocar o suporte.\n2. Trocar o anel.\n3. Pegar o ponto de mana.'
        ],
        ['person', 'Aceitei o primeiro. E agora?'],
        ['ai', 'O próximo é o anel: procure vida e resistência a dano de frio.'],
        ['shortened', ''],
        ['person', 'Qual anel eu procuro?'],
        ['ai', 'Um com **vida** e **resistência a dano de frio**. Não precisa ser caro.']
      ]
    },
    next: {
      label: 'Plano para mais dano',
      character: 'Infernalist · Nível 42',
      said: [
        ['person', 'Achei o anel. Qual é o último passo?'],
        ['ai', 'O ponto de mana. Com ele, o plano está completo.']
      ]
    }
  },
  en: {
    general: {
      label: 'What is a build?',
      character: '',
      said: [
        ['person', 'What is a build?'],
        ['ai', 'The choices of a character: items, skills and points.']
      ]
    },
    monk: {
      label: 'Cold resistance of the monk',
      character: 'Invoker · Level 61',
      said: [
        ['person', 'Is my cold resistance low?'],
        ['ai', 'It is at 41%. The usual cap is 75%, so look for a ring with cold.']
      ]
    },
    older: {
      label: 'First weapons',
      character: 'Infernalist · Level 12',
      said: [
        ['person', 'Which weapon do I use at first?'],
        ['ai', 'A simple staff with spell damage is enough until level 20.']
      ]
    },
    witch: {
      label: 'A plan for more damage',
      character: 'Infernalist · Level 42',
      said: [
        ['person', 'I want more damage without losing life. I never use two-handed weapons.'],
        [
          'ai',
          'Noted: **no two-handed weapons**. The plan has three steps:\n\n1. Swap the support.\n2. Swap the ring.\n3. Take the mana point.'
        ],
        ['person', 'I accepted the first. What now?'],
        ['ai', 'The ring is next: look for life and cold resistance.'],
        ['shortened', ''],
        ['person', 'Which ring do I look for?'],
        ['ai', 'One with **life** and **cold resistance**. It does not have to be expensive.']
      ]
    },
    next: {
      label: 'A plan for more damage',
      character: 'Infernalist · Level 42',
      said: [
        ['person', 'I found the ring. What is the last step?'],
        ['ai', 'The mana point. With it, the plan is complete.']
      ]
    }
  }
}
