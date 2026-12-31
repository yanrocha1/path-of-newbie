import { describe, expect, it } from 'vitest'
import {
  groupParts,
  levelsInName,
  orderParts,
  reachOf,
  sameLevelParts,
  titleOfGuide,
  withOwnNames,
  type PartFacts
} from './build-parts'

const part = (name: string, more: Partial<PartFacts> = {}): PartFacts => ({
  id: name,
  name,
  file: name,
  guide: 'maxroll.gg/poe2/build-guides/invented',
  className: 'Witch',
  ascendancy: null,
  points: 0,
  fileLevel: null,
  nameLevel: levelsInName(name).from,
  lastLevel: levelsInName(name).to,
  ...more
})
const levels = (parts: readonly PartFacts[]) =>
  orderParts(parts).map(({ name, level, by, isSure }) => [name, level, by, isSure])

describe('the level in a name', () => {
  it.each([
    ['Campaign Minions (level 22)', 22, null],
    ['Early Mapping Lv.55+', 55, null],
    ['Nível 30 até 64', 30, 64],
    ['Leveling 1-20', 1, 20],
    ['Mapping 65+', 65, null],
    ['Leveling to level 65', null, 65],
    ['até o nível 40', null, 40],
    ['T15+ Maps', null, null],
    ['Tier 15+ Maps', null, null],
    ['Act 3', null, null],
    ['Acts 1-3 Campaign', null, null],
    ['Ato 4 a 6', null, null],
    ['Act 1 - 3+', null, null],
    ['Tier 1-15 Maps', null, null],
    ['Phase 2 - 4', null, null],
    ['Invented Build - Act 4 Decay +', null, null],
    ["Invented Build - T15's", null, null],
    ['Patch 0.4-0.5', null, null],
    ['Level 120', null, null],
    ['Mid CI', null, null]
  ])('reads %s', (name, from, to) => {
    expect(levelsInName(name)).toEqual({ from, to })
  })
})

describe('the order of the parts of a guide', () => {
  it('goes by what the file says, then by its name, whatever the order they came in', () => {
    expect(
      levels([
        part('Late (Lv. 90)', { points: 120 }),
        part('Campaign Minions (level 22)', { points: 60, fileLevel: 20 }),
        part('Campaign Crossbow', { points: 26, fileLevel: 1 })
      ])
    ).toEqual([
      ['Campaign Crossbow', 1, 'file', true],
      ['Campaign Minions (level 22)', 20, 'file', true],
      ['Late (Lv. 90)', 90, 'name', true]
    ])
  })

  it('goes by the points when nothing says a level, and says it is not sure', () => {
    const found = orderParts([
      part('Late', { points: 121 }),
      part('Mid CI', { points: 110 }),
      part('Early Mapping', { points: 90 }),
      part('Campaign Minions (level 22)', { points: 78 }),
      part('Campaign Crossbow', { points: 26 })
    ])
    expect(found.map(({ name }) => name)).toEqual([
      'Campaign Crossbow',
      'Campaign Minions (level 22)',
      'Early Mapping',
      'Mid CI',
      'Late'
    ])
    expect(found.map(({ by }) => by)).toEqual(['points', 'name', 'name', 'points', 'points'])
    expect(found.filter(({ isSure }) => isSure)).toHaveLength(2)
    // Each begins where the one before it is whole, and never before it.
    const at = found.map(({ level }) => level)
    expect(at[0]).toBe(1)
    expect(at[1]).toBe(22)
    expect(at[2]).toBe(65)
    expect(at.every((level, index) => index === 0 || level > at[index - 1]!)).toBe(true)
    expect(at.at(-1)).toBeLessThan(100)
  })

  it('does not believe a file of the end that begins at level 1 against its own name', () => {
    expect(
      levels([
        part('Leveling', { fileLevel: 1, points: 30 }),
        part('Endgame 70+', { fileLevel: 1, points: 115 })
      ])
    ).toEqual([
      ['Leveling', 1, 'file', true],
      ['Endgame 70+', 70, 'name', false]
    ])
  })

  it('needs no question for one file alone', () => {
    expect(levels([part('Invented', { points: 120 })])).toEqual([['Invented', 1, 'points', true]])
  })

  it('leaves two ends at the same level for the person to choose', () => {
    const parts = orderParts([
      part('Leveling', { fileLevel: 1, points: 40 }),
      part('Late Budget (Lv 90)', { points: 118 }),
      part('Late Expensive (Lv 90)', { points: 121 })
    ])
    expect(sameLevelParts(parts).map((all) => all.map(({ name }) => name))).toEqual([
      ['Late Budget (Lv 90)', 'Late Expensive (Lv 90)']
    ])
    // Without a level, the same name but for the price is the same moment.
    const unsaid = orderParts([
      part('Leveling', { fileLevel: 1, points: 80 }),
      part('Final barata', { points: 112 }),
      part('Final cara', { points: 121 })
    ])
    expect(sameLevelParts(unsaid)).toHaveLength(1)
    expect(unsaid.every(({ by, isSure }) => by === 'file' || !isSure)).toBe(true)
  })
})

describe('a level said in words', () => {
  const levelsOf = (...all: readonly [name: string, points: number][]) =>
    orderParts(all.map(([name, points]) => part(name, { points }))).map(({ name, level, by }) => [
      name,
      level,
      by
    ])

  it('begins each act where the campaign has it, and the maps after the campaign', () => {
    expect(levelsOf(['Act 1-3', 44], ['Act 4', 62], ['Early Maps', 63])).toEqual([
      ['Act 1-3', 1, 'name'],
      ['Act 4', 45, 'name'],
      ['Early Maps', 65, 'name']
    ])
    expect(levelsOf(['Atos I a III', 44], ['Ato 4', 62], ['Primeiros mapas', 63])).toEqual([
      ['Atos I a III', 1, 'name'],
      ['Ato 4', 45, 'name'],
      ['Primeiros mapas', 65, 'name']
    ])
  })

  it('never begins the maps or the end before 65, with few points or after others', () => {
    for (const act of ['Akt 4', 'Acto 4', 'Acte IV', 'Akt 4-6']) {
      expect(levelsOf(['Leveling', 44], [act, 62])[1]).toEqual([act, 45, 'name'])
    }
    const late = levelsOf(['Early Maps', 60], ['Mapping', 70], ['Endgame', 75], ['Act 4', 58])
    expect(late.map(([name]) => name)).toEqual(['Act 4', 'Early Maps', 'Mapping', 'Endgame'])
    expect(late.slice(1).every(([, level]) => Number(level) >= 65)).toBe(true)
    expect(levelsOf(['Act 4', 90], ['Mapas', 50])).toEqual([
      ['Act 4', 45, 'name'],
      ['Mapas', 65, 'name']
    ])
    expect(levelsOf(['Leveling', 40], ['Fim de jogo', 45])[1]).toEqual([
      'Fim de jogo',
      65,
      'points'
    ])
    expect(levelsOf(['Leveling', 40], ["T15's", 45])[1]).toEqual(["T15's", 65, 'points'])
  })

  it('believes the file, and a number in the name, over the words', () => {
    expect(
      orderParts([
        part('Early Maps', { fileLevel: 58 }),
        part('Mapping Lv. 62', { points: 9 })
      ]).map(({ level, by }) => [level, by])
    ).toEqual([
      [58, 'file'],
      [62, 'name']
    ])
    // Written from level 1 to the end, as many are, it says nothing of when it begins.
    expect(orderParts([part('Endgame', { fileLevel: 1, points: 40 })])[0]?.level).toBe(65)
  })

  it('goes by the files when all of them have the name of the guide inside', () => {
    const files = ['Act 1-3', 'Act 4', 'Early Maps'].map((file, at) =>
      part('Lich Endgame Guide', { id: file, file, points: 50 + at })
    )
    expect(orderParts(files).map(({ file, level }) => [file, level])).toEqual([
      ['Act 1-3', 1],
      ['Act 4', 45],
      ['Early Maps', 65]
    ])
  })
})

describe('phases of two guides', () => {
  const [ONE, TWO] = ['maxroll.gg/one', 'maxroll.gg/two']
  it('sees that both bring the beginning, whatever each author calls the build', () => {
    const found = orderParts([
      part('Author Build - Campaign', { guide: ONE, points: 50 }),
      part('Other Build - Campaign', { guide: TWO, points: 46 }),
      part('Other Build - Act 4 Decay +', { guide: TWO, points: 62 }),
      part("Other Build - T15's", { guide: TWO, points: 110 })
    ])
    expect(sameLevelParts(found).map((all) => all.map(({ name }) => name))).toEqual([
      ['Other Build - Campaign', 'Author Build - Campaign']
    ])
    expect(found.filter(({ isSure }) => isSure).map(({ name }) => name)).toEqual([
      'Other Build - Act 4 Decay +'
    ])
  })
  it('does not take two phases for one because of a short ending or a price', () => {
    const found = orderParts([
      part('Mapping - v2', { points: 80 }),
      part('Campaign - v2', { points: 40 }),
      part('Endgame - budget', { points: 112 })
    ])
    expect(sameLevelParts(found)).toEqual([])
  })
})

describe('how far what came goes', () => {
  it('tells the level it ends at, and when that is only by its points', () => {
    expect(reachOf({ level: 1, points: 26, lastLevel: 20 })).toEqual({ level: 20, isSure: true })
    const guessed = reachOf({ level: 1, points: 26, lastLevel: null })
    expect(guessed?.isSure).toBe(false)
    expect(guessed?.level).toBeGreaterThan(15)
    expect(guessed?.level).toBeLessThan(25)
  })
  it('says nothing of a build that goes to the end', () => {
    expect(reachOf({ level: 90, points: 121, lastLevel: null })).toBeNull()
    expect(reachOf({ level: 1, points: 115, lastLevel: null })).toBeNull()
    expect(reachOf({ level: 1, points: 0, lastLevel: null })).toBeNull()
  })
})

it('tells apart files that all have the name of the guide inside', () => {
  const same = [part('Lich', { file: 'Early' }), part('Lich', { file: 'Late' }), part('Other')]
  expect(withOwnNames(same).map(({ name }) => name)).toEqual(['Early', 'Late', 'Other'])
})

it('names a build by the address of its guide, and never by a number', () => {
  expect(titleOfGuide('maxroll.gg/poe2/build-guides/minion-lich-build-guide')).toBe('Minion Lich')
  expect(titleOfGuide('maxroll.gg/poe2/build-guides/lich-da-neblina')).toBe('Lich da Neblina')
  expect(titleOfGuide('maxroll.gg/poe2/build-guides/the-hand-of-frost')).toBe('The Hand of Frost')
  expect(titleOfGuide('maxroll.gg/poe2/pob/x81k2j9')).toBe('')
  expect(titleOfGuide('')).toBe('')
})

describe('which files are of one guide', () => {
  const names = (parts: readonly PartFacts[]) => {
    const { groups, isSure } = groupParts(parts)
    return { groups: groups.map((group) => group.map(({ name }) => name)), isSure }
  }
  it('joins those of one guide page by itself, also before the ascendancy', () => {
    const [early, late] = [part('a', { className: null }), part('b', { ascendancy: 'Lich' })]
    expect(names([early, late])).toEqual({ groups: [['a', 'b']], isSure: true })
  })
  it('never joins another class or another guide', () => {
    expect(
      names([part('a'), part('b', { className: 'Monk' }), part('c', { guide: 'maxroll.gg/x' })])
        .groups
    ).toEqual([['a'], ['b'], ['c']])
  })
  it('asks when nothing says the guide, or the ascendancies differ', () => {
    for (const other of [part('b', { guide: '' }), part('b', { ascendancy: 'Infernalist' })]) {
      expect(names([part('a', { ascendancy: 'Lich' }), other])).toEqual({
        groups: [['a', 'b']],
        isSure: false
      })
    }
  })
})
