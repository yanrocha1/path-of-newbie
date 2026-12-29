import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isPortugueseItem } from '../../../../shared/poe2/copied-item'
import { readTradeStats, readUniqueRolls, type CopiedWorth } from '../../../../shared/poe2/trade'
import { itemInEnglish } from '../../item-language'
import { NO_LIMITS } from '../trade-limits'
import { createTradeSite } from '../trade-site'
import { createTradeValueDesk } from '../trade-value-desk'
import { DAGGER, daggerMarket } from './dagger-market.test-support'
import { copiedText, fairOf, GOODS, marketOf, NOW, type Why } from './goods-market.test-support'
import { openMarket } from './pretend-market.test-support'
import { RATES, type PretendAd } from './pretend-piece.test-support'
import { STATS_FILE, UNIQUES_FOLDER } from './trade-stat-texts.test-support'

const STATS = readTradeStats(STATS_FILE)
const UNIQUES = readUniqueRolls(
  readdirSync(UNIQUES_FOLDER)
    .filter((name) => name.endsWith('.lua'))
    .map((name) => readFileSync(join(UNIQUES_FOLDER, name), 'utf8'))
)

export type Case = {
  readonly id: string
  readonly why: Why
  readonly text: string
  /** In exalted. */
  readonly fair: number
  readonly ads: () => readonly PretendAd[]
}
export const DAGGER_ID = 'real-dagger-engulf'
export const CASES: readonly Case[] = [
  {
    id: DAGGER_ID,
    why: 'rare-line',
    text: DAGGER.text,
    fair: DAGGER.fair,
    ads: daggerMarket
  },
  ...GOODS.map((good) => ({
    id: good.id,
    why: good.why,
    text: copiedText(good),
    fair: fairOf(good),
    ads: () => marketOf(good)
  }))
]

/** From the worst to the best. `closed-below` is the one that makes a person sell for nothing: a value
 *  said as certain that is less than 70% of what it is worth. */
export const VERDICTS = ['closed-below', 'floor-below', 'above', 'no-answer', 'right'] as const
export type Verdict = (typeof VERDICTS)[number]
export type Measured = {
  readonly id: string
  readonly why: Why
  readonly fair: number
  readonly said: CopiedWorth | null
  /** In exalted: between the low and the high of what was said. */
  readonly value: number | null
  readonly verdict: Verdict
  readonly searches: number
  readonly notKnown: readonly string[]
  readonly missed: readonly string[]
}

const RIGHT_FROM = 0.7
const RIGHT_TO = 1.5
export function judge(
  said: CopiedWorth | null,
  fair: number
): { readonly value: number | null; readonly verdict: Verdict } {
  const rate = said?.is === 'range' ? RATES[said.currency] : undefined
  if (said?.is !== 'range' || rate === undefined) {
    return { value: null, verdict: 'no-answer' }
  }
  const value = Math.sqrt(said.low * said.high) * rate
  const share = value / fair
  const verdict =
    share < RIGHT_FROM
      ? said.atLeast
        ? 'floor-below'
        : 'closed-below'
      : share > RIGHT_TO
        ? 'above'
        : 'right'
  return { value, verdict }
}

/** Copies the item as the person does, and nothing else: no click on what the app offers after. */
export async function measure({ id, why, text, fair, ads }: Case): Promise<Measured> {
  let clock = NOW
  const market = openMarket(ads(), () => clock)
  const desk = createTradeValueDesk({
    stats: async () => STATS,
    uniques: async () => UNIQUES,
    site: createTradeSite('http://pretend.test', market.fetchFn),
    league: 'Pretend League',
    inExalted: (coin) => RATES[coin] ?? null,
    hasOldRates: () => false,
    remember: async () => NO_LIMITS,
    save: async () => {},
    now: () => clock,
    wait: async (ms) => {
      clock += ms
    }
  })
  const english = isPortugueseItem(text) ? await itemInEnglish(text) : { text, missed: [] }
  const told: CopiedWorth[] = []
  await desk.of(
    english.text,
    new AbortController().signal,
    (worth) => told.push(worth),
    english.missed
  )
  const said = told.at(-1) ?? null
  return {
    id,
    why,
    fair,
    said,
    ...judge(said, fair),
    searches: market.queries.length,
    notKnown: market.notKnown,
    missed: english.missed
  }
}

const SAID: Readonly<Record<Verdict, string>> = {
  'closed-below': 'ABAIXO, valor fechado',
  'floor-below': 'abaixo, dito "a partir de"',
  above: 'acima',
  'no-answer': 'sem resposta',
  right: 'certo'
}
const GROUPS: Readonly<Record<Why, string>> = {
  'rare-line': 'linha rara',
  combination: 'combinação',
  'top-number': 'número no topo'
}
const round = (value: number): string =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: value < 10 ? 1 : 0 })
const inCoins = (exalted: number): string =>
  exalted >= RATES.divine
    ? `${round(exalted / RATES.divine)} div`
    : exalted >= RATES.chaos
      ? `${round(exalted / RATES.chaos)} chaos`
      : `${round(exalted)} ex`

function words({ said }: Measured): string {
  if (said?.is !== 'range') {
    return said?.is ?? 'nada'
  }
  const { low, high, currency, atLeast, trust } = said
  const range = low === high ? round(low) : `${round(low)} a ${round(high)}`
  return `${atLeast ? 'a partir de ' : ''}${range} ${currency} (${trust})`
}

export const countOf = (all: readonly Measured[], verdict: Verdict): number =>
  all.filter((one) => one.verdict === verdict).length

/** For the pull request, in Portuguese as the rest of it. */
export function tableOf(all: readonly Measured[]): string {
  const row = (cells: readonly (string | number)[]): string => `| ${cells.join(' | ')} |`
  const share = ({ value, fair }: Measured): string =>
    value === null ? '-' : `${round((100 * value) / fair)}%`
  const groups = [...Object.entries(GROUPS), ['', '**Total**'] as const].map(([why, name]) => {
    const some = all.filter((one) => why === '' || one.why === why)
    return row([name, some.length, ...VERDICTS.map((verdict) => countOf(some, verdict))])
  })
  const items = all
    .toSorted((one, other) => VERDICTS.indexOf(one.verdict) - VERDICTS.indexOf(other.verdict))
    .map((one) =>
      row([
        one.id,
        GROUPS[one.why],
        inCoins(one.fair),
        words(one),
        share(one),
        SAID[one.verdict],
        one.searches
      ])
    )
  return [
    row(['Grupo', 'Itens', ...VERDICTS.map((verdict) => SAID[verdict])]),
    row(['---', '---', ...VERDICTS.map(() => '---')]),
    ...groups,
    '',
    row(['Item', 'O preço vem de', 'Justo', 'O app disse', 'Do justo', 'Resultado', 'Buscas']),
    row(Array.from({ length: 7 }, () => '---')),
    ...items
  ].join('\n')
}
