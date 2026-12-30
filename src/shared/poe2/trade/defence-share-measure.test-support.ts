import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { realAds } from '../price-curve/real-ads.test-support'
import type { KeptAd } from '../price-curve/kept-ads'
import { DEFENCES, shareOf, speedIn, type DefenceKind } from './defence-share'
import { linesOfItem } from './copied-lines'
import { listedRange } from './listed-range'
import { besideItsBest, NEAR_BEST } from './near-best'
import { readLine } from './trade-stats'

export const MEASURED: readonly DefenceKind[] = ['body', 'helmet', 'gloves', 'boots']
const HOUR = 60 * 60_000
const BASES = 'resources/pob-engine/pob/src/Data/Bases'

type Seen = { readonly percent: number; readonly divines: number; readonly at: number }

/** The real ads of energy shield alone: boots only with the speed that was measured. */
export const seenOf = (kind: DefenceKind, days: readonly number[]): readonly Seen[] =>
  realAds(true).flatMap((ad): readonly Seen[] => {
    const lines = ad.lines.map(([text]) => text)
    const share = ad.kind === kind ? shareOf(kind, ad, lines) : null
    const isOne =
      share?.of.join() === 'es' &&
      days.includes(new Date(ad.at).getUTCDate()) &&
      (kind !== 'boots' || speedIn(lines) >= 30)
    return isOne
      ? [{ percent: share.percent, divines: (ad.amount * ad.rate) / ad.divine, at: ad.at }]
      : []
  })

const MOST = 0.9
const BESIDE = 8
const FEWEST_ADS = 5
const FEWEST_HOURS = 2

export const askingEnough = (seen: readonly Seen[], least: number): number =>
  seen.filter(({ divines }) => divines >= least).length

/** The lowest percent from which nine in ten ask this much, in divine: of all from there up, and of those just above it.
 *  Null when the ads do not say. */
export function chosenFrom(seen: readonly Seen[], least: number): number | null {
  for (let from = 40; from <= 120; from += 1) {
    const above = seen.filter(({ percent }) => percent >= from)
    const near = above.filter(({ percent }) => percent < from + BESIDE)
    const hours = new Set(above.map(({ at }) => Math.floor(at / HOUR))).size
    if (
      near.length >= FEWEST_ADS &&
      hours >= FEWEST_HOURS &&
      [above, near].every((some) => askingEnough(some, least) >= MOST * some.length)
    ) {
      return from
    }
  }
  return null
}

const NAMES = { ar: 'Armour', ev: 'Evasion', es: 'EnergyShield' } as const
function baseDefences(): ReadonlyMap<string, readonly number[]> {
  const files = ['body', 'helmet', 'gloves', 'boots'].map((name) =>
    readFileSync(join(process.cwd(), BASES, `${name}.lua`), 'utf8')
  )
  return new Map(
    files.flatMap((file) =>
      file.split(/^itemBases\[/m).flatMap((text) => {
        const name = /^\s*name = "([^"]+)"/m.exec(text)?.[1]
        return name
          ? [
              [
                name,
                DEFENCES.map((one) =>
                  Number(new RegExp(`\\b${NAMES[one]} = (\\d+)`).exec(text)?.[1] ?? 0)
                )
              ] as const
            ]
          : []
      })
    )
  )
}

const RUNES = [0, 14, 16, 18, 20]
/** How far the sum of the base and the lines is from what each ad shows, with the runes that come nearest:
 *  the ads do not say which they have. */
export function sumsOf(kind: DefenceKind): readonly number[] {
  const bases = baseDefences()
  return realAds(true).flatMap((ad: KeptAd) => {
    const base = ad.kind === kind ? bases.get(ad.base)?.[2] : 0
    if (!base || !(ad.es > 0) || ad.ar + ad.ev > 0) {
      return []
    }
    let [flat, more] = [0, 0]
    for (const [text] of ad.lines) {
      const { shape, numbers } = readLine(text)
      flat += shape === '# to maximum energy shield' ? numbers[0] : 0
      more += /^#% increased energy shield$/.test(shape) ? numbers[0] : 0
    }
    const runes = Array.from({ length: ad.sockets }).reduce<readonly number[]>(
      (sums) => [...new Set(sums.flatMap((sum) => RUNES.map((one) => sum + one)))],
      [0]
    )
    const misses = runes.map((rune) =>
      Math.abs(((base + flat) * (1 + (more + rune) / 100) * 1.2) / ad.es - 1)
    )
    return [Math.min(...misses)]
  })
}

const inExaltedOf =
  (divine: number) =>
  (coin: string): number | null =>
    ({ exalted: 1, divine })[coin] ?? null
const LINES = { body: 'Body Armours', helmet: 'Helmets', gloves: 'Gloves', boots: 'Boots' } as const
const textOf = (ad: KeptAd, kind: DefenceKind): string =>
  `Item Class: ${LINES[kind]}\nRarity: Rare\nPretend Name\n${ad.base}\n--------\nQuality: +20%\nEnergy Shield: ${Math.round(ad.es)}\n--------\nItem Level: 82\n--------\n${ad.lines.map(([text]) => text).join('\n')}`

export type Widened = {
  /** Said closed and below 70% of what the piece itself asked. */
  readonly closedLow: { readonly before: number; readonly after: number }
  readonly closedRight: { readonly before: number; readonly after: number }
}
/** Every real ad as the item copied, and a search that lost its energy shield: it brings the ten cheapest of
 *  the kind, of those with at least this much of the item's. */
export function widened(days: readonly number[], least: number): Widened {
  const counts = { low: [0, 0], right: [0, 0] }
  for (const kind of MEASURED) {
    const all = realAds(true).filter(
      (ad) => ad.kind === kind && ad.es > 0 && days.includes(new Date(ad.at).getUTCDate())
    )
    for (const own of all) {
      const inExalted = inExaltedOf(own.divine)
      const asks = (ad: KeptAd): number => (ad.amount * ad.rate) / ad.divine
      const found = all
        .filter((ad) => ad !== own && ad.es >= own.es * least)
        .toSorted((one, other) => asks(one) - asks(other))
      const listed = found.slice(0, 10).map((ad, at) => ({
        amount: asks(ad),
        currency: 'divine',
        instant: true,
        seller: `Pretend#${at}`,
        listedAt: null
      }))
      const range = listedRange(listed, inExalted, { total: found.length })
      const item = linesOfItem(textOf(own, kind))
      if (!range || !item || range.atLeast) {
        continue
      }
      const whole = { ...range, is: 'range', total: found.length, at: own.at, league: '' } as const
      const search = { status: { option: 'securable' }, stats: [], filters: {} } as never
      const said = besideItsBest({ ...whole, search }, item, inExalted)
      const middle =
        (Math.sqrt(range.low * range.high) * (inExalted(range.currency) ?? 0)) / own.divine
      const isLow = middle < asks(own) * 0.7
      const count = isLow ? counts.low : counts.right
      count[0] += 1
      count[1] += said.atLeast ? 0 : 1
    }
  }
  const { low, right } = counts
  return {
    closedLow: { before: low[0]!, after: low[1]! },
    closedRight: { before: right[0]!, after: right[1]! }
  }
}

const FIRST = [25, 27]
const LAST = [28, 29]
/** On which days each step was chosen, and on which it was then proven. */
export const SPLITS = [
  { chosen: LAST, proven: FIRST },
  { chosen: [25, 27, 28], proven: [29] }
] as const
export const provenIn = (kind: DefenceKind, at: number, days: readonly number[]) => {
  const { percent, divines } = NEAR_BEST[kind][at]!
  const above = seenOf(kind, days).filter((one) => one.percent >= percent)
  return { of: above.length, in: askingEnough(above, divines) }
}

/** In Portuguese, for the documents. */
export const measured = (): string =>
  [
    '| Peça | A partir de | Pedem ao menos | Escolhido em | Lá | Provado em | Lá |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...MEASURED.flatMap((kind) =>
      NEAR_BEST[kind].map(({ divines }, at) => {
        const { chosen, proven } = SPLITS[at]!
        const [one, other] = [chosen, proven].map((days) => provenIn(kind, at, days))
        const from = chosenFrom(seenOf(kind, chosen), divines)
        return `| ${[kind, `${from}%`, `${divines} Divine`, chosen.join(', '), `${one!.in} de ${one!.of}`, proven.join(', '), `${other!.in} de ${other!.of}`].join(' | ')} |`
      })
    ),
    '',
    '| A busca trouxe | Dias | Baixas fechadas antes | agora | Certas ou altas fechadas antes | agora |',
    '| --- | --- | --- | --- | --- | --- |',
    ...[0, 0.5, 0.8, 0.96].flatMap((least) =>
      [FIRST, LAST].map((days) => {
        const { closedLow, closedRight } = widened(days, least)
        const from = least === 0 ? 'qualquer escudo' : `de ${100 * least}% do escudo para cima`
        return `| ${[from, days.join(' e '), closedLow.before, closedLow.after, closedRight.before, closedRight.after].join(' | ')} |`
      })
    ),
    '',
    '| Peça | Anúncios | A conta do total bate até 1% | até 3% | Maior erro |',
    '| --- | --- | --- | --- | --- |',
    ...MEASURED.map((kind) => {
      const sums = sumsOf(kind)
      const within = (most: number): number => sums.filter((miss) => miss <= most).length
      return `| ${[kind, sums.length, within(0.01), within(0.03), `${(100 * Math.max(...sums)).toFixed(1)}%`].join(' | ')} |`
    }),
    ''
  ].join('\n')
