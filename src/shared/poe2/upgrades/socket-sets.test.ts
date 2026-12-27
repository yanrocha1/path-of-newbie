import { describe, expect, it } from 'vitest'
import { socketSets, type SocketOption } from './socket-sets'

const option = (delta: SocketOption['delta'], more: Partial<SocketOption> = {}): SocketOption => ({
  delta,
  limitKey: null,
  limit: Infinity,
  cost: 0.003,
  ...more
})
const model = {
  before: { damage: 100, toughness: 100, '=FireResist': 45 },
  floors: { '=FireResist': 75 },
  minion: false
}
const best = (options: readonly SocketOption[], used = {}, floors = model.floors) =>
  socketSets(
    { ...model, floors },
    options,
    [0, 1].map(() => ({ options: options.map((_, at) => at), now: 0 })),
    { goal: 'damage', keep: 5, margins: {}, used }
  )[0]

describe('socketSets', () => {
  const fire = option({ '=FireResist': 15 })
  const damage = option({ damage: 10 })

  it('never gives up what the build needs for damage', () => {
    expect(best([fire, damage])).toEqual([0, 0])
  })

  it('finds two changes that only pay together', () => {
    const muchFire = option({ '=FireResist': 30 })
    expect(best([fire, damage, muchFire])?.toSorted()).toEqual([1, 2])
  })

  it('respects a limit shared by the whole build', () => {
    const rare = option({ damage: 20 }, { limitKey: 'idol', limit: 1 })
    const free = { '=FireResist': 0 }
    expect(best([fire, damage, rare], {}, free)?.toSorted()).toEqual([1, 2])
    expect(best([fire, damage, rare], { idol: 1 }, free)).toEqual([1, 1])
  })
})
