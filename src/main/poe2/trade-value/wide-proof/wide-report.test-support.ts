import type { Heard } from './ask-app.test-support'
import { CHECKS, inExalted, type Check, type Contradiction } from './contradictions.test-support'
import type { Reason } from './fair-price.test-support'
import type { Item } from './wide-collection.test-support'

/** From the worst to the best. `closed-below`: a value said as certain below 70% of the fair one. */
export const VERDICTS = [
  'closed-below',
  'floor-below',
  'above',
  'floor-above',
  'unsure',
  'no-answer',
  'right'
] as const
export type Verdict = (typeof VERDICTS)[number]
export type Looked = Pick<Item, 'id' | 'kind' | 'goal' | 'fair' | 'why'> & {
  readonly language: string
  readonly isDetailed: boolean
  readonly said: string
  readonly trust: string
  readonly value: number | null
  readonly verdict: Verdict
  readonly searches: number
  readonly contradictions: readonly Contradiction[]
  readonly text: string
}

const RIGHT_FROM = 0.7
const RIGHT_TO = 1.5
/** So little, in exalted, is nothing to anybody. */
const NOTHING = 3
export function judged({ fair, piece }: Item, { worth }: Heard): Pick<Looked, 'value' | 'verdict'> {
  const range = inExalted(worth)
  if (!range) {
    // It says to identify the piece first, and that is all there is to say.
    const isRight = piece.isUnidentified && worth?.is === 'identify'
    return {
      value: null,
      verdict: isRight ? 'right' : worth?.is === 'unsure' ? 'unsure' : 'no-answer'
    }
  }
  const { middle: value, isFloor } = range
  const isNear = Math.abs(value - fair) <= NOTHING
  const verdict =
    !isNear && value < RIGHT_FROM * fair
      ? isFloor
        ? 'floor-below'
        : 'closed-below'
      : !isNear && value > RIGHT_TO * fair
        ? isFloor
          ? 'floor-above'
          : 'above'
        : 'right'
  return { value, verdict }
}

export const SAID: Readonly<Record<Verdict, string>> = {
  'closed-below': 'ABAIXO, valor fechado',
  'floor-below': 'abaixo, "a partir de"',
  above: 'acima, valor fechado',
  'floor-above': 'acima, "a partir de"',
  unsure: 'não sei dizer',
  'no-answer': 'sem resposta',
  right: 'certo'
}
const REASONS: Readonly<Record<Reason, string>> = {
  line: 'uma linha',
  combination: 'combinação',
  total: 'total de defesa ou dano',
  'rare-line': 'linha rara',
  nothing: 'quase nada'
}
export const CHECK_WORDS: Readonly<Record<Check, string>> = {
  language: 'inglês ou português',
  detail: 'cópia detalhada ou simples',
  order: 'linhas em outra ordem',
  chat: 'cartão e chat',
  shopping: 'comprado pela lista de compras e não reconhecido',
  enchant: 'linha da corrupção com ou sem "(enchant)" no fim',
  'cheaper-as-good': 'há igual ou melhor à venda por menos',
  'better-roll': 'número melhor, valor menor',
  'better-tier': 'nível melhor de linha, valor menor',
  'without-best': 'sem a melhor linha, valor maior',
  'worse-tier': 'nível pior de linha, valor maior',
  searches: 'mais de duas buscas',
  'not-read': 'linha em português que o app não leu',
  'unknown-filter': 'filtro que o site não tem'
}
const HOW = {
  closed: 'valor fechado',
  floor: 'com "a partir de"',
  silence: 'um deles sem valor',
  words: 'só nas palavras'
} as const

const row = (cells: readonly (string | number)[]): string => `| ${cells.join(' | ')} |`
const head = (cells: readonly string[]): readonly string[] => [
  row(cells),
  row(cells.map(() => '---'))
]
const round = (value: number): string =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: value < 10 ? 1 : 0 })
export const inCoins = (exalted: number): string =>
  exalted >= 353.9
    ? `${round(exalted / 353.9)} div`
    : exalted >= 17.86
      ? `${round(exalted / 17.86)} chaos`
      : `${round(exalted)} ex`

function counted(
  title: string,
  all: readonly Looked[],
  groups: readonly (readonly [name: string, some: readonly Looked[]])[]
): readonly string[] {
  return [
    ...head([title, 'Itens', ...VERDICTS.map((one) => SAID[one]), 'Com contradição']),
    ...[...groups, ['**Total**', all] as const].map(([name, some]) =>
      row([
        name,
        some.length,
        ...VERDICTS.map((verdict) => some.filter((one) => one.verdict === verdict).length),
        some.filter(({ contradictions }) => contradictions.length > 0).length
      ])
    ),
    ''
  ]
}
const by = <Key extends string>(
  all: readonly Looked[],
  key: (one: Looked) => Key,
  name: (key: Key) => string = (one) => one
) => [...Map.groupBy(all, key)].map(([one, some]) => [name(one), some] as const)

/** For the pull request, in Portuguese as the rest of it. */
export function wideReport(all: readonly Looked[]): string {
  const contradictions = all.flatMap((item) => item.contradictions.map((one) => ({ ...one, item })))
  const rows = CHECKS.flatMap((check) =>
    (['closed', 'floor', 'silence', 'words'] as const).flatMap((how) => {
      const some = contradictions
        .filter((one) => one.check === check && one.how === how)
        .toSorted((one, other) => other.times - one.times)
      return some.length === 0
        ? []
        : [
            row([
              CHECK_WORDS[check],
              HOW[how],
              some.length,
              new Set(some.map(({ item }) => item.id)).size,
              `até ${round(some[0].times)}x`,
              `${some[0].item.id}: ${some[0].said.replaceAll('|', '/')}`
            ])
          ]
    })
  )
  const items = all
    .filter(({ verdict }) => verdict !== 'right')
    .toSorted(
      (one, other) =>
        VERDICTS.indexOf(one.verdict) - VERDICTS.indexOf(other.verdict) || other.fair - one.fair
    )
    .map(({ id, why, fair, said, trust, value, verdict }) =>
      row([
        id,
        REASONS[why],
        inCoins(fair),
        said,
        trust || '-',
        value === null ? '-' : `${round((100 * value) / fair)}%`,
        SAID[verdict]
      ])
    )
  return [
    ...counted(
      'Tipo de peça',
      all,
      by(all, ({ kind }) => kind)
    ),
    ...counted(
      'De onde vem o preço',
      all,
      by(
        all,
        ({ why }) => why,
        (why) => REASONS[why]
      )
    ),
    ...counted(
      'Que item é',
      all,
      by(all, ({ goal }) => goal)
    ),
    ...counted(
      'Como foi copiado',
      all,
      by(all, ({ language, isDetailed }) => `${language}, ${isDetailed ? 'detalhado' : 'simples'}`)
    ),
    ...head(['Contradição', 'Como', 'Vezes', 'Itens', 'Tamanho', 'O maior exemplo']),
    ...rows,
    '',
    ...head([
      'Item que não saiu certo',
      'O preço vem de',
      'Justo',
      'O app disse',
      'Confiança',
      'Do justo',
      'Resultado'
    ]),
    ...items
  ].join('\n')
}
