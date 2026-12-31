import { describe, expect, it } from 'vitest'
import type { PartFacts } from './build-parts'
import { guideKey, ONE_GUIDE } from './guide-names'
import { layOut, pickOfGuide, toJoin } from './parts-layout'
import { pickAll, pickOnly } from './same-name'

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

describe('files of one name with points far apart', () => {
  const same = { name: 'Lich', file: 'export' }
  const files = [40, 80, 118].map((points, at) =>
    part(`f${points}`, { ...same, points, made: 1_000 * (3 - at) })
  )

  it('says nothing of versions, and uses each at the level its points tell', () => {
    const laid = laidInEveryOrder(files)
    expect(laid.map(({ id, used, beside, why }) => [id, used, beside, why])).toEqual([
      ['f40', true, null, []],
      ['f80', true, null, []],
      ['f118', true, null, []]
    ])
    const levels = laid.map(({ level }) => level)
    expect(levels[0]).toBe(1)
    expect(levels[1]).toBeGreaterThan(25)
    expect(levels[2]).toBeGreaterThan(levels[1]! + 20)
    const { parts } = layOut(files, NONE)
    expect(parts.slice(1)).toMatchObject([
      { by: 'points', isSure: false, shared: 'Lich\nexport' },
      { by: 'points', isSure: false }
    ])
  })

  it('uses only the one the person says, until they want all again', () => {
    const only = laidInEveryOrder(files, [pickOnly('f80')])
    expect(only.filter(({ used }) => used)).toMatchObject([{ id: 'f80', why: ['person'] }])
    expect(only.filter(({ beside }) => beside === 'same-name')).toHaveLength(2)
    const all = laidInEveryOrder(files, [pickOnly('f80'), pickAll('Lich\nexport')])
    expect(all.every(({ used }) => used)).toBe(true)
  })

  it('keeps the level the name says for the first of them, and the one the person gives', () => {
    const acts = [60, 100].map((points) =>
      part(`a${points}`, { name: 'Act 4', file: 'Act 4', points })
    )
    const [, first, second] = layOut([START, ...acts], NONE).parts
    expect(first).toMatchObject({ id: 'a60', level: 45, isSure: true, used: true })
    expect(second).toMatchObject({ id: 'a100', by: 'points', isSure: false, used: true })
    expect(second!.level).toBeGreaterThan(45)
    const said = layOut([START, ...acts], { said: { a100: 70 }, picked: [] }).parts[2]
    expect(said).toMatchObject({ id: 'a100', level: 70, by: 'person', used: true })
  })

  it('still takes a phase that was downloaded again for a newer version', () => {
    const again = part('again', { ...same, points: 84, made: 9_000 })
    expect(laidInEveryOrder([...files.slice(0, 2), again]).slice(1)).toMatchObject([
      { id: 'again', used: true, why: ['newest'] },
      { id: 'f80', used: false, beside: 'version' }
    ])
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

describe('files with no link whose names say two guides', () => {
  const of = (guide: string, link = '') =>
    ['Act 1-3', 'Act 4', 'Endgame'].map((name, at) =>
      part(`${guide} ${name}`, { points: 40 + at * 35, guide: link })
    )
  const both = [...of('Raio'), ...of('Cometa')]
  const idsOf = (guides: readonly (readonly PartFacts[])[]) =>
    guides.map((all) => all.map(({ id }) => id.split(' ')[0])).map((all) => [...new Set(all)])

  it('asks before it mixes them, also with a link in only one of them', () => {
    for (const files of [
      both,
      [...of('Raio', 'maxroll.gg/poe2/build-guides/raio'), ...of('Cometa')]
    ]) {
      for (const order of [files, files.toReversed()]) {
        const { parts, guides, isByName } = layOut(order, NONE)
        expect(parts).toEqual([])
        expect(isByName).toBe(true)
        expect(idsOf(guides).toSorted()).toEqual([['Cometa'], ['Raio']])
      }
    }
  })

  it('makes the build of the one they pick, or of all of them when it is one guide', () => {
    const one = layOut(both, { said: {}, picked: [pickOfGuide(guideKey(both[3]!))] })
    expect(one.parts.map(({ id }) => id)).toEqual([
      'Cometa Act 1-3',
      'Cometa Act 4',
      'Cometa Endgame'
    ])
    expect(one.apart).toHaveLength(3)
    expect(idsOf(one.left)).toEqual([['Raio']])
    const all = layOut(both, { said: {}, picked: [ONE_GUIDE] })
    expect(all.parts).toHaveLength(6)
    expect(all).toMatchObject({ guides: [], apart: [], isByName: false })
  })

  it('reads the name of the guide before the phase, inside the file or outside', () => {
    const files = ['Um', 'Dois'].flatMap((name) =>
      ['Campaign', 'Early Maps'].map((file) =>
        part(`${name} ${file}`, { name: `Guia ${name}`, file })
      )
    )
    expect(layOut(files, NONE).guides).toHaveLength(2)
    const shared = ['Um', 'Dois'].flatMap((name) =>
      [40, 90].map((points) => part(`${name}${points}`, { name, file: 'export', points }))
    )
    expect(layOut(shared, NONE).guides).toHaveLength(2)
  })

  it('asks nothing when the names say one guide, or none', () => {
    for (const names of [
      ['Raio - Campaign', 'Raio Deadeye - Early Game', 'Guia Raio v2 - Aspirational'],
      ['Act 1-3', 'Act 4 Raio', 'Endgame Gelo', 'Endgame Fogo'],
      ['Raio - Campaign', 'Early Maps', 'Endgame'],
      ['Campaign', 'Midgame', 'Min Max'],
      ['export', 'planner']
    ]) {
      const files = names.map((name, at) => part(name, { points: 20 + at * 30 }))
      expect(layOut(files, NONE).guides, names.join()).toEqual([])
    }
  })
})
