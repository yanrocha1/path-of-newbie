import { describe, expect, it } from 'vitest'
import { withGameNames } from '../build/build-summary'
import { ENGLISH_WORDS, gameWords } from '.'

// Made-up words: the test is about the numbers and the choice, not about the game's texts.
const WORDS = gameWords({
  version: 'test',
  names: {
    bases: { 'Oak Wand': 'Varinha de Teste' },
    uniques: {},
    gems: { Spark: 'Gema de Teste' },
    points: { Reach: 'Alcance', 'Reach#7': 'Outro Alcance' },
    words: {}
  },
  abouts: {},
  lines: [
    ['{0}% increased Cold Damage', '{0}% de teste frio'],
    ['Adds {0} to {1} Fire Damage', 'De {1} até {0} de teste'],
    ['Gain 5 for {0} seconds', 'Ganha 5 por {0} testes'],
    [
      'Has {0} Slots',
      [
        [[[1, 1]], 'Tem {0} lugar'],
        [[[2, null]], 'Tem {0} lugares']
      ]
    ],
    ['{0}% less Damage', '-{0}% de dano'],
    ['{0}% more Damage', '+{0}% de dano'],
    ['+{0} to Life', '+{0} de vida'],
    ['Burns for {0} seconds\nand then stops', 'Queima {0} testes e para'],
    ['Stops', 'Para\naqui']
  ],
  phrases: [
    ['Grants Skill: Level {0} {name}', 'Concede: {name} nível {0}', ['gems']],
    ['Small ones also grant {name}', 'Pequenas concedem {name}', 'line']
  ]
})

describe('lines of the game in another language', () => {
  it.each([
    ['37% increased Cold Damage', '37% de teste frio'],
    ['(5-8)% increased Cold Damage', '(5-8)% de teste frio'],
    ['Adds 1,204 to 2.5 Fire Damage', 'De 2.5 até 1,204 de teste'],
    ['Has 1 Slots', 'Tem 1 lugar'],
    ['Has +3 Slots', 'Tem +3 lugares']
  ])('keeps the numbers of %s', (english, said) => {
    expect(WORDS.line(english)).toBe(said)
  })

  it.each(['Gain 6 for 2 seconds', '37% reduced Cold Damage', 'Has 0 Slots', 'constructor'])(
    'leaves %s in English when no rule is about it',
    (english) => {
      expect(WORDS.line(english)).toBe(english)
      expect(WORDS.name('bases', english)).toBe(english)
    }
  )
})

describe('what the translation writes in its own way', () => {
  it.each([
    ['20% less Damage', '-20% de dano'],
    ['(5-8)% less Damage', '-(5-8)% de dano'],
    ['20% more Damage', '+20% de dano'],
    ['+12 to Life', '+12 de vida'],
    ['-12 to Life', '-12 de vida']
  ])('gives %s the right sign', (english, said) => {
    expect(WORDS.line(english)).toBe(said)
  })

  it.each([
    ['Grants Skill: Level 18 Spark', 'Concede: Gema de Teste nível 18'],
    ['Small ones also grant 20% less Damage', 'Pequenas concedem -20% de dano'],
    ['Grants Skill: Level 18 Unknown', 'Grants Skill: Level 18 Unknown'],
    ['Small ones also grant nothing known', 'Small ones also grant nothing known']
  ])('puts the known name in %s', (english, said) => {
    expect(WORDS.line(english)).toBe(said)
  })

  it('never translates half of a sentence', () => {
    const half = '20% less Damage\nand something unknown'
    expect(WORDS.line(half)).toBe(half)
  })

  it('joins the lines the game broke, and leaves the others in English', () => {
    expect(
      WORDS.lines(['+12 to Life', 'Burns for 3 seconds', 'and then stops', 'Unknown', 'Stops'])
    ).toEqual(['+12 de vida', 'Queima 3 testes e para', 'Unknown', 'Para', 'aqui'])
    expect(ENGLISH_WORDS.lines(['Stops'])).toEqual(['Stops'])
  })

  it('tells apart two points with the same English name', () => {
    expect(WORDS.point(7, 'Reach')).toBe('Outro Alcance')
    expect(WORDS.point(8, 'Reach')).toBe('Alcance')
    expect(WORDS.point(8, 'Unknown')).toBe('Unknown')
  })
})

describe('the summary the AI reads', () => {
  const summary = JSON.stringify({
    itemsOfTheBuild: [{ slot: 'Weapon 1', base: 'Oak Wand', name: 'Made Up' }],
    gems: [{ name: 'Spark', supports: ['Unknown Support'] }]
  })

  it('gains only the names that have a translation', () => {
    expect(JSON.parse(withGameNames(summary, WORDS))).toEqual({
      ...JSON.parse(summary),
      namesInGame: { 'Oak Wand': 'Varinha de Teste', Spark: 'Gema de Teste' }
    })
  })

  it('stays the same for a game in English', () => {
    expect(withGameNames(summary, ENGLISH_WORDS)).toBe(summary)
  })
})
