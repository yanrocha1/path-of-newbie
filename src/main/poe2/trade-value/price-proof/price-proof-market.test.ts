import { describe, expect, it } from 'vitest'
import { daggerMarket, RECORDED } from './dagger-market.test-support'
import { fairOf, GOODS, marketOf, NOW, WHYS, type Good } from './goods-market.test-support'
import { CASES, measure, type Measured } from './price-proof.test-support'
import { siteRate, valueOf, type PretendAd } from './pretend-piece.test-support'
import { searchMarket } from './pretend-search.test-support'

const inExalted = ({ amount, currency }: PretendAd): number => amount * siteRate(currency)
const middle = (values: readonly number[]): number => {
  const sorted = values.toSorted((one, other) => one - other)
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2
  )
}

/** What someone who knows the game would ask: what makes the price, and as much of it. */
function knowing(good: Good): object {
  const lines = good.keys.filter((key) => key.includes('.'))
  const least = (key: string, own: number): object =>
    own < 0 ? { max: own * 0.97 } : { min: own * (key === 'ilvl' ? 0.98 : 0.97) }
  const stats = lines.map((id) => {
    const own = good.own.find((said) => said.split(' | ')[0].endsWith(id.split('.')[1])) ?? ''
    const [stat, text] = own.replaceAll(/[{}]/g, '').split(' | ')
    const value = valueOf({ stat, text })
    return { id, ...(value !== null && { value: least(id, value) }) }
  })
  const numbers = good.keys.filter((key) => key in good.numbers)
  const group = (isMap: boolean): object =>
    Object.fromEntries(
      numbers
        .filter((key) => key.startsWith('map_') === isMap)
        .map((key) => [key, least(key, good.numbers[key])])
    )
  return {
    status: { option: 'securable' },
    ...(good.name && { name: good.name }),
    stats: [{ type: 'and', filters: stats }],
    filters: {
      type_filters: {
        filters: {
          category: { option: good.category },
          rarity: { option: good.rarity.toLowerCase() },
          ...(good.keys.includes('ilvl') && { ilvl: { min: good.itemLevel - 1 } })
        }
      },
      equipment_filters: {
        filters: {
          ...group(false),
          ...(good.keys.includes('rune_sockets') && { rune_sockets: { min: good.sockets } })
        }
      },
      map_filters: { filters: group(true) },
      trade_filters: { filters: { collapse: { option: 'true' } } }
    }
  }
}

describe('the pretend market of the price proof', () => {
  it('has at least sixty goods, a third for each reason of a price', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(60)
    const shares = WHYS.map((why) => CASES.filter((one) => one.why === why).length / CASES.length)
    expect(Math.min(...shares)).toBeGreaterThan(0.3)
  })

  it.each(GOODS.map((good) => [good.id, good] as const))(
    'shows what %s is worth to who asks for what makes its price',
    (_, good) => {
      const { found } = searchMarket(marketOf(good), knowing(good), 'asc', NOW)
      const value = middle(found.slice(0, 10).map(inExalted)) / fairOf(good)
      expect(value).toBeGreaterThan(0.7)
      expect(value).toBeLessThan(1.5)
    }
  )

  it('answers the six recorded searches of the real dagger as the real site did', () => {
    const market = daggerMarket()
    RECORDED.forEach(({ stats, dps, total, prices }) => {
      const answer = searchMarket(
        market,
        {
          status: { option: 'securable' },
          stats: [
            {
              type: 'and',
              filters: stats.map(([stat, min]) => ({
                id: `explicit.${stat}`,
                ...(min > 1 && { value: { min } })
              }))
            }
          ],
          filters: { equipment_filters: { filters: { dps: { min: dps } } } }
        },
        'asc',
        NOW
      )
      expect(Math.abs(answer.total - total)).toBeLessThanOrEqual(total * 0.02)
      const ratio = middle(answer.found.slice(0, 10).map(inExalted)) / middle(prices)
      // The six were asked minutes apart, so an ad of one may be missing from another.
      expect(ratio).toBeGreaterThan(0.5)
      expect(ratio).toBeLessThan(1.3)
    })
  })

  // It copies all 72 items, one after the other: slow on a busy machine.
  it('understands all that the app asks, and the app all that is copied', async () => {
    const all: Measured[] = []
    for (const one of CASES) {
      all.push(await measure(one))
    }
    expect(all.flatMap(({ notKnown }) => notKnown)).toEqual([])
    expect(all.flatMap(({ missed }) => missed)).toEqual([])
  }, 60_000)
})
