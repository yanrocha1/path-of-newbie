import {
  BENCH_PT,
  HALF_TRAIL_PT,
  TRAIL_EN,
  TRAIL_PT
} from '../../../../shared/poe2/documents/made-up-documents.fixture-data'
import type { KeptDocument } from './documents-store'

// Invented titles, so that a photo tells nothing of the game.

const small = (title: string, about: string, subject: string, className = ''): string =>
  `[pagina] ${title}\npromessa: ${about}\nversao: 0.9.9\nassunto: ${subject}\nclasse: ${className}\n[passos]\n- Um passo inventado\n[fontes]\n- Caderno | https://example.com/x`

const TEXTS = {
  pt: [
    TRAIL_PT,
    BENCH_PT,
    small('Gemas **de teste** por nível', 'Qual gema inventada entra em cada nível.', 'gemas'),
    small(
      'Lista de compras de brincadeira',
      'O que comprar primeiro com pouco dinheiro.',
      'moedas'
    ),
    small(
      'Mapa dos pontos da árvore de papel',
      'Em que ordem gastar os vinte primeiros pontos.',
      'árvore'
    ),
    small('Botas: quando trocar', 'Três sinais de que a sua já ficou para trás.', 'itens'),
    small('Primeiros mapas sem susto', 'Como escolher os dez primeiros.', 'mapas'),
    small(
      'Resumo do meu personagem de teste',
      'Pontos fortes, pontos fracos e o próximo passo.',
      'build'
    ),
    small('Quanto vale a caixa azul de mentira', 'Quando abrir e quando vender fechada.', 'moedas'),
    small('Frascos em dois minutos', 'O que cada linha faz, sem enrolação.', 'itens'),
    small(
      'Suportes que quase ninguém usa, com um nome comprido para ver onde ele é cortado na lista',
      'Cinco ideias baratas para experimentar.',
      'gemas'
    ),
    small('Perguntas que eu sempre faço', 'As respostas curtas, num lugar só.', 'outro')
  ],
  en: [
    TRAIL_EN,
    small(
      'The **pretend** bench',
      'How to turn a common ring into one worth wearing.',
      'crafting',
      'Chronomancer'
    ),
    small('**Test** gems by level', 'Which made-up gem comes in at each level.', 'gems')
  ]
} as const

const DAY = 86_400_000

export function madeUpList(count: number, language: 'pt' | 'en' = 'pt'): readonly KeptDocument[] {
  return TEXTS[language].slice(0, count).map((text, at) => ({
    id: `doc-0000000${(at + 1).toString(16)}`,
    text,
    state: 'ready',
    madeAt: new Date(Date.now() - at * DAY * (at > 2 ? 2.6 : 1)).toISOString()
  }))
}

export const COMING = 'doc-000000c0'
export const UNSURE = 'doc-000000d0'
const now = (): string => new Date(Date.now() + 1000).toISOString()

export const beingMade = (): KeptDocument => ({
  id: COMING,
  text: HALF_TRAIL_PT,
  state: 'making',
  madeAt: now()
})
export const stoppedHalfway = (): KeptDocument => ({ ...beingMade(), state: 'failed' })
export const neverMade = (): KeptDocument => ({ ...stoppedHalfway(), text: '' })
/** What a page looks like when the AI says neither the version nor where it got it from. */
export const unsureOne = (): KeptDocument => ({
  id: UNSURE,
  text: '[pagina] Um guia **sem prova** [?]\npromessa: Escrito de cabeça, para mostrar o que falta.\n[passos]\n- Junte três pedras de papel [?]\n  Troque com quem estiver perto. {Pedra Que Não Existe} também serve.',
  state: 'ready',
  madeAt: now()
})
