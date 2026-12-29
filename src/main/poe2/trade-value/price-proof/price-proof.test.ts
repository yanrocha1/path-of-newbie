import { writeFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  CASES,
  countOf,
  DAGGER_ID,
  measure,
  tableOf,
  type Measured
} from './price-proof.test-support'
import { RATES } from './pretend-piece.test-support'

const MOST_SEARCHES = 2
const MOST_WITHOUT_VALUE = 0.25

let all: readonly Measured[] = []
beforeAll(async () => {
  const measured: Measured[] = []
  for (const one of CASES) {
    measured.push(await measure(one))
  }
  all = measured
  const { POE2_PRICE_PROOF_TABLE: file } = process.env
  if (file) {
    writeFileSync(file, `${tableOf(all)}\n`)
  }
}, 60_000)

describe('the value of what the person copied', () => {
  it('is never said as certain when it is far below what the item is worth', () => {
    expect(
      all.flatMap(({ id, verdict }) => (verdict === 'closed-below' ? [id] : [])),
      tableOf(all)
    ).toEqual([])
  })

  it('is between 3 and 8 divine for the real dagger', () => {
    const value = (all.find(({ id }) => id === DAGGER_ID)?.value ?? 0) / RATES.divine
    expect(value).toBeGreaterThanOrEqual(3)
    expect(value).toBeLessThanOrEqual(8)
  })

  it('is of use for three in four', () => {
    const useless = all.length - countOf(all, 'right')
    expect(useless / all.length).toBeLessThanOrEqual(MOST_WITHOUT_VALUE)
  })

  it('takes no more than two searches', () => {
    expect(all.flatMap(({ id, searches }) => (searches > MOST_SEARCHES ? [id] : []))).toEqual([])
  })
})
