import { describe, expect, it } from 'vitest'
import type { PartFacts } from './build-parts'
import { layOut, pickOfGuide, toJoin } from './parts-layout'

const part = (id: string, more: Partial<PartFacts> = {}): PartFacts => ({
  id,
  name: id,
  file: id,
  guide: '',
  className: 'Witch',
  ascendancy: null,
  points: 100,
  fileLevel: null,
  nameLevel: null,
  lastLevel: null,
  mark: id,
  ...more
})
const NONE = { said: {}, picked: [] }
const START = part('Act 1-3', { points: 40 })

function everyOrder<T>(all: readonly T[]): readonly (readonly T[])[] {
  return all.length < 2
    ? [all]
    : all.flatMap((one, at) =>
        everyOrder(all.filter((_, other) => other !== at)).map((rest) => [one, ...rest])
      )
}
/** The date a file came is its turn: it is never what chooses. */
const laidInEveryOrder = (parts: readonly PartFacts[], picked: readonly string[] = []) => {
  const found = everyOrder(parts).map((order) =>
    layOut(
      order.map((one, at) => ({ ...one, at })),
      { said: {}, picked }
    ).parts.map(({ id, level, used, beside, why }) => ({ id, level, used, beside, why }))
  )
  expect(new Set(found.map((one) => JSON.stringify(one))).size).toBe(1)
  return found[0]!
}

describe('two endings of one guide', () => {
  it('suggests the same one in any order, and says why', () => {
    const tied = ['Endgame Fogo', 'Endgame Gelo', 'Endgame Raio'].map((name) => part(name))
    expect(laidInEveryOrder([START, ...tied])).toMatchObject([
      { id: 'Act 1-3', used: true, why: [] },
      { id: 'Endgame Fogo', used: true, why: ['name'] },
      { id: 'Endgame Gelo', used: false, beside: 'option' },
      { id: 'Endgame Raio', used: false, beside: 'option' }
    ])
    const fewer = part('Endgame Vento', { points: 90 })
    expect(laidInEveryOrder([START, ...tied.slice(0, 2), fewer])[1]).toMatchObject({
      id: 'Endgame Vento',
      why: ['points']
    })
    const cheap = part('Endgame Zinco budget')
    expect(laidInEveryOrder([START, tied[0]!, cheap])[1]).toMatchObject({
      id: cheap.id,
      why: ['cheap']
    })
  })

  it('uses the one the person picked, and only one', () => {
    const tied = [part('Endgame Fogo'), part('Endgame Gelo')]
    expect(laidInEveryOrder([START, ...tied], ['Endgame Gelo'])).toMatchObject([
      { id: 'Act 1-3' },
      { id: 'Endgame Gelo', used: true, why: ['person'] },
      { id: 'Endgame Fogo', used: false }
    ])
  })
})

describe('a phase that came again', () => {
  const same = { name: 'Act 4', file: 'Act 4', points: 60 }
  const old = part('old', { ...same, made: 1_000 })
  const now = part('now', { ...same, made: 2_000 })

  it('keeps the newest version beside the other, with the same name and as many points', () => {
    expect(laidInEveryOrder([START, old, now])).toMatchObject([
      { id: 'Act 1-3' },
      { id: 'now', level: 45, used: true, why: ['newest'] },
      { id: 'old', level: 45, used: false, beside: 'version' }
    ])
    expect(laidInEveryOrder([START, old, now], ['old'])[1]).toMatchObject({
      id: 'old',
      used: true,
      why: ['person']
    })
  })

  it('takes as one two files that bring the same, whatever their names, and joins one of them', () => {
    const copy = part('copy', {
      name: 'Ato 4',
      file: 'outro nome',
      points: 60,
      mark: 'now',
      made: 3
    })
    const { parts } = layOut([START, now, copy], NONE)
    expect(parts.map(({ id, beside }) => [id, beside])).toEqual([
      ['Act 1-3', null],
      ['now', null],
      ['copy', 'again']
    ])
    expect(toJoin(parts).map(({ id }) => id)).toEqual(['Act 1-3', 'now'])
  })

  it('does not take for versions the files of a guide that writes its name in all of them', () => {
    const all = ['Act 1-3', 'Act 4', 'Early Maps'].map((file) => part(file, { name: 'Lich' }))
    expect(laidInEveryOrder(all).every(({ used }) => used)).toBe(true)
  })
})

describe('files of two guides of one class', () => {
  const [ONE, TWO] = ['maxroll.gg/poe2/build-guides/um', 'maxroll.gg/poe2/build-guides/dois']
  const files = [
    part('a1', { name: 'Act 1-3', guide: ONE }),
    part('a2', { name: 'Endgame', guide: ONE }),
    part('b1', { name: 'Act 1-3', guide: TWO }),
    part('b2', { name: 'Act 4', guide: TWO }),
    part('b3', { name: 'Early Maps', guide: TWO })
  ]

  it('mixes nothing before the person says which guide', () => {
    for (const order of [files, files.toReversed()]) {
      const { parts, guides } = layOut(order, NONE)
      expect(parts).toEqual([])
      expect(guides.map((all) => all.map(({ id }) => id).toSorted())).toEqual([
        ['b1', 'b2', 'b3'],
        ['a1', 'a2']
      ])
    }
  })

  it('makes the build of that guide alone, and says what stayed out', () => {
    const { parts, apart, guides } = layOut(files, { said: {}, picked: [pickOfGuide(ONE)] })
    expect(parts.map(({ id, used, why }) => [id, used, why])).toEqual([
      ['a1', true, []],
      ['a2', true, []]
    ])
    expect(apart.map(({ id }) => id)).toEqual(['b1', 'b2', 'b3'])
    expect(guides).toEqual([])
  })

  it('takes a file that names no guide as one of the only guide there is', () => {
    expect(layOut([files[0]!, part('Act 4')], NONE).parts).toHaveLength(2)
  })
})
