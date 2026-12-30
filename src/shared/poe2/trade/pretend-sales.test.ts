import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { closerLook, closerSearch, type Checkable } from './closer-look'
import { searchOfItem } from './item-value-search'
import { rangeFound, secondSearch, worthOfBoth } from './second-search'
import { PRETEND_KIND_NAMES, PRETEND_UNIQUES, type PretendKind } from './pretend-kinds.test-support'
import { NOW, pretendMarket, type MarketKind } from './pretend-sales.test-support'
import type { TradeQuery } from './trade-link'
import { readTradeStats } from './trade-stats'
import type { Trust } from './trust'
import { readUniqueRolls } from './unique-rolls'

/** `POE2_PRETEND_SEEDS=101-120` measures a thousand items of each kind and prints the table that
 *  `docs/path-of-newbie/VALOR-SIMULADO.md` keeps. 1 to 20 were for choosing the limits, and never for that.
 *  `POE2_PRETEND_MARKET=other` measures the market that no limit was chosen in, and `crowded` one with
 *  five times the ads. */
const [FROM, TO] = (process.env.POE2_PRETEND_SEEDS ?? '201-203').split('-').map(Number)

const stats = readTradeStats(
  readFileSync(
    resolve(
      import.meta.dirname,
      '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'
    ),
    'utf8'
  )
)
const searches: number[] = []
const known = { stats: async () => stats, uniques: async () => readUniqueRolls([PRETEND_UNIQUES]) }

/** Of what each item is really worth: 1 is right, 2 is twice as much. */
type Said = {
  readonly trust: Trust
  readonly middle: number
  readonly start: number
  /** Said as "from so much up". */
  readonly atLeast: boolean
  readonly quick: number | null
  readonly patient: number | null
}
type Measured = {
  readonly first: Said | null
  readonly closer: Said | null
  /** How many of its lines came at the best of their range, or nearly. */
  readonly tops: number
}

async function measure(kind: PretendKind, market: MarketKind): Promise<readonly Measured[]> {
  const all: Measured[] = []
  for (let seed = FROM!; seed <= TO!; seed += 1) {
    const {
      targets,
      search,
      inExalted,
      oldRates: hasOldRates
    } = pretendMarket(seed, kind, stats, {
      market
    })
    for (const { text, worth, lines } of targets) {
      const of = (await searchOfItem(text, known))!
      const look = (query: TradeQuery): Checkable | null => {
        const { total, listed } = search(query)
        if (total === 0) {
          return { is: 'none', search: query }
        }
        return rangeFound({ ...of, query }, { total, listed }, inExalted, about)
      }
      const about = { now: NOW, hasOldRates, league: '' }
      /** As the desk does for every copy, with a second search when the first said too little. */
      const automatic = (): Checkable | null => {
        const answer = search(of.query)
        const alone = look(of.query)
        const low = alone?.is === 'range' ? alone.low * inExalted(alone.currency)! : null
        const next = secondSearch(of, { total: answer.total, low }, inExalted)
        searches.push(next ? 2 : 1)
        return next
          ? (worthOfBoth(of, answer, next, search(next.query), inExalted, about) ?? {
              is: 'none',
              search: of.query
            })
          : alone
      }
      const said = (one: Checkable | null): Said | null => {
        if (one?.is !== 'range') {
          return null
        }
        const part = (amount: number): number => (amount * inExalted(one.currency)!) / worth
        return {
          trust: one.trust,
          start: part(one.low),
          atLeast: one.atLeast === true,
          middle: part(Math.sqrt(one.low * one.high)),
          quick: one.sale ? part(one.sale.quick) : null,
          patient: one.sale ? part(one.sale.patient) : null
        }
      }
      const first = automatic()
      const isDone = first?.is === 'range' && first.search !== of.query
      const next = !isDone && first && closerSearch(of, first.is === 'range' ? first.total : 0)
      const second = next && look(next.query)
      const both = first && next && second ? closerLook(first, second, next.how, inExalted) : first
      all.push({
        first: said(first),
        closer: said(both),
        tops: lines.filter(({ isTop }) => isTop).length
      })
    }
  }
  return all
}

/** In the middle of all of them, how far it is from right, up or down: 0.5 is half as much again. */
function errorOf(parts: readonly number[]): number {
  const far = parts.map((part) => Math.abs(Math.log(part))).toSorted((a, b) => a - b)
  return Math.exp(far[Math.floor(far.length / 2)]!) - 1
}
const shareOf = (parts: readonly number[], is: (part: number) => boolean): number =>
  parts.filter(is).length / parts.length
const isHalf = (part: number): boolean => part < 0.5
const isDouble = (part: number): boolean => part > 2
/** The person would sell it for less than seven tenths of what it is worth. */
const isCheap = (part: number): boolean => part < 0.7
const numbers = (all: readonly (number | null | undefined)[]): number[] =>
  all.filter((one): one is number => typeof one === 'number')

const percent = (share: number): string => `${Math.round(share * 100)}%`
const row = (name: string, parts: readonly number[], of: number): string =>
  `| ${[name, percent(parts.length / of), percent(errorOf(parts)), percent(shareOf(parts, isHalf)), percent(shareOf(parts, isDouble))].join(' | ')} |`

/** Both sides of the error, in all the items of a group: said too low, as a range or as "from so much
 *  up", and said too high. */
function sidesOf(name: string, all: readonly Measured[], which: 'first' | 'closer'): string {
  const said = all.flatMap(({ [which]: one }) => one ?? [])
  const ranges = said.filter(({ atLeast }) => !atLeast)
  const share = (some: readonly unknown[]): string => percent(some.length / all.length)
  const quick = numbers(said.map((one) => one.quick))
  return `| ${[
    name,
    all.length,
    share(said),
    share(said.filter(({ atLeast }) => atLeast)),
    share(said.filter(({ middle }) => isCheap(middle))),
    share(ranges.filter(({ middle }) => isCheap(middle))),
    share(ranges.filter(({ start }) => isCheap(start))),
    share(said.filter(({ middle }) => isDouble(middle))),
    share(quick),
    share(quick.filter(isCheap)),
    share(quick.filter(isDouble))
  ].join(' | ')} |`
}

it('in a pretend market, is trusted more where it errs less, and seldom says less than the item is worth', async () => {
  const market = (process.env.POE2_PRETEND_MARKET ?? 'usual') as MarketKind
  const byKind = new Map<PretendKind, readonly Measured[]>()
  for (const kind of PRETEND_KIND_NAMES) {
    byKind.set(kind, await measure(kind, market))
  }
  const all = [...byKind.values()].flat()
  const middles = (which: 'first' | 'closer', trust?: Trust): number[] =>
    numbers(all.map(({ [which]: said }) => (trust && said?.trust !== trust ? null : said?.middle)))
  if (process.env.POE2_PRETEND_SEEDS) {
    const lines = [...byKind].flatMap(([kind, of]) => [
      row(`${kind} quick`, numbers(of.map(({ first }) => first?.quick)), of.length),
      row(`${kind} patient`, numbers(of.map(({ first }) => first?.patient)), of.length)
    ])
    for (const which of ['first', 'closer'] as const) {
      for (const what of ['quick', 'patient'] as const) {
        const prices = numbers(all.map(({ [which]: said }) => said?.[what]))
        lines.push(row(`${which} ${what}`, prices, all.length))
      }
      lines.push(row(`${which} all`, middles(which), all.length))
      for (const trust of ['high', 'medium', 'low'] as const) {
        lines.push(row(`${which} ${trust}`, middles(which, trust), all.length))
      }
    }
    lines.push(
      '| group | items | said | from up | all < 70% | range < 70% | start < 70% | > 2x | price | price < 70% | price > 2x |'
    )
    for (const which of ['first', 'closer'] as const) {
      const none = all.filter(({ tops }) => tops === 0)
      const one = all.filter(({ tops }) => tops === 1)
      const some = all.filter(({ tops }) => tops > 1)
      lines.push(sidesOf(`${which} all`, all, which), sidesOf(`${which} no top`, none, which))
      lines.push(sidesOf(`${which} one top`, one, which), sidesOf(`${which} tops`, some, which))
    }
    lines.push(...[...byKind].map(([kind, of]) => sidesOf(kind, of, 'first')))
    const twice = searches.filter((many) => many > 1).length / searches.length
    lines.push(`second search in ${percent(twice)}`)
    process.stdout.write(`${lines.join('\n')}\n`)
  }
  const [high, medium, low] = (['high', 'medium', 'low'] as const).map((trust) =>
    middles('first', trust)
  )
  expect(errorOf(high!)).toBeLessThan(errorOf(medium!))
  expect(errorOf(medium!)).toBeLessThan(errorOf(low!) / 1.5)
  expect(shareOf(high!, isDouble)).toBeLessThan(market === 'crowded' ? 0.3 : 0.15)
  expect(shareOf(high!, isHalf)).toBeLessThan(market === 'crowded' ? 0.3 : 0.15)
  // A closer look asks only for the ones as good or better, so far fewer are said too low.
  expect(shareOf(middles('closer'), isCheap)).toBeLessThan(shareOf(middles('first'), isCheap))
  // What came at its best is what was sold too cheap: 20% of them before the ads were compared, and 43% of them
  // among many ads. "From so much up" sells nothing for less.
  const best = all.flatMap(({ first, tops }) =>
    first && tops > 1 && !first.atLeast ? first.middle : []
  )
  expect(shareOf(best, isCheap)).toBeLessThan(market === 'crowded' ? 0.3 : 0.15)
  // Before weak lines stopped choosing what to compare with, 44% of all were said for more than twice.
  expect(shareOf(middles('first'), isDouble)).toBeLessThan(0.35)
  // And no price to list it for is paid with one far too high.
  expect(shareOf(numbers(all.map(({ first }) => first?.quick)), isDouble)).toBeLessThan(0.25)
  // Nothing is said to list what is not to be trusted.
  expect(all.some(({ first }) => first?.trust === 'low' && first.quick !== null)).toBe(false)
}, 60_000)
