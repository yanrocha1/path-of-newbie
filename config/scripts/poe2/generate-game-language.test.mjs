import { describe, expect, it } from 'vitest'
import { gemTextsOf, namesOf, pointNamesOf, rulesOf } from './game-text/translation.mjs'

const said = (string, more = {}) => ({ string, condition: [{}], index_handlers: [[]], ...more })
// Made-up texts in the shape of the real files.
const rules = (english, translated, used = []) =>
  rulesOf(
    [
      [
        [{ ids: ['one'], trade_stats: [{}], English: english }],
        [{ ids: ['one'], Portuguese: translated }]
      ]
    ],
    used
  )

describe('the sentences of the game in two languages', () => {
  it('keeps the sign and hides the marks of the game', () => {
    expect(
      rules([said('{0}% less [Hit|Hits]')], [said('\u3164-{0}% de [Hit|Hits|acertos]')]).lines
    ).toEqual([['{0}% less Hits', '-{0}% de acertos']])
  })

  it('writes the plus the game puts by itself', () => {
    expect(
      rules([said('{0} to Life', { format: ['+#'] })], [said('{0} de vida', { format: ['+#'] })])
        .lines
    ).toEqual([['+{0} to Life', '+{0} de vida']])
  })

  it.each([
    ['another number', 'Has 40% of {0}', 'Tem 50% de {0}'],
    ['a number left out', 'Hits {0} times', 'Acerta vezes'],
    ['a clause of its own', '{0} is Reflected', '{0} refletido, se menos de 100'],
    ['the opposite sign', '{0}% more Damage', '-{0}% de dano'],
    ['a mark left open', '{0} Freeze', '{0} [Freeze|congela'],
    ['an error of the game', 'For each {0}', '#ERROR!'],
    ['the whole for an addition', '+{0} metres to radius', 'Raio de {0} metros'],
    [
      'another weapon',
      '{0}% increased Attack Speed with Quarterstaves',
      'Velocidade de ataque com machados aumentada em {0}%'
    ]
  ])('leaves in English a translation with %s', (_, english, other) => {
    expect(rules([said(english)], [said(other)]).lines).toEqual([])
  })

  it.each([
    ['Each 0.5 seconds, {0}', 'A cada 0,5 segundo, {0}'],
    ['After 2000 Mana, {0}', 'Após 2.000 de mana, {0}'],
    ['In eight seconds, {0}', 'Em 8 segundos, {0}']
  ])('knows %s says the same', (english, other) => {
    expect(rules([said(english)], [said(other)]).lines).toEqual([[english, other]])
  })

  it('joins the variants by their place, and takes none that is for a table', () => {
    const one = { condition: [{ min: 1, max: 1 }] }
    expect(
      rules(
        [said('Damage@{0}'), said('Fires {0} arrow', one), said('Fires {0} arrows')],
        [said('Dano@{0}'), said('Dispara {0} flecha', one), said('Dispara {0} flechas')]
      ).lines
    ).toEqual([
      ['Fires {0} arrow', 'Dispara {0} flecha'],
      ['Fires {0} arrows', 'Dispara {0} flechas']
    ])
  })

  it('counts apart what the game itself has in English', () => {
    const { lines, untranslated } = rules([said('Same {0}')], [said('Same {0}')])
    expect([lines, untranslated.size]).toEqual([[], 1])
  })
})

describe('the names of the game in two languages', () => {
  // Neither the key nor the `id` of a point is its number in the trees.
  const points = (...names) =>
    Object.fromEntries(
      names.map((name, at) => [`p${at}`, { id: `point${at}`, hash: at + 7, name }])
    )
  const pair = [
    points('Reach', 'Reach', 'Oak', 'Oak'),
    points('Alcance', 'Braço', 'Carvalho', 'Oak')
  ]

  it('leaves out a name with two translations, but not one the game left once in English', () => {
    const wanted = new Set(['Reach', 'Oak'])
    const names = namesOf([{ pair, fields: ['name'] }], wanted)
    expect(names).toEqual({ Oak: 'Carvalho' })
    expect(pointNamesOf(pair, names, wanted)).toEqual({ 'Reach#7': 'Alcance', 'Reach#8': 'Braço' })
  })

  it('gives a gem the description of its own skill, though ours has older words', () => {
    const gem = (name, text) => ({
      G: { base_item: { display_name: name }, support_text: text, grants_skills: ['S'] }
    })
    const files = {
      gems: [gem('Heft', 'Hits harder.'), gem('Peso', 'Bate mais.')],
      skills: [{}, {}]
    }
    for (const about of ['Hits  harder.', 'Hit much harder.']) {
      expect(gemTextsOf(files, { Heft: { skill: 'S', about } }).abouts).toEqual({
        Heft: 'Bate mais.'
      })
    }
    expect(gemTextsOf(files, { Heft: { skill: 'T', about: 'Hits harder.' } })).toEqual({
      names: {},
      abouts: {}
    })
  })

  it.each([
    ['another number', 'For the last two seconds.', 'Nos últimos 4 segundos.', {}],
    ['a mark left open', 'Skills that Hit.', 'Habilidades que [Hit|atacam.', {}],
    ['a number written out', 'In eight seconds.', 'Em 8 segundos.', { S: 'Em 8 segundos.' }]
  ])('reads a description with %s', (_, about, said, abouts) => {
    const skill = (description) => ({ S: { active_skill: { description } } })
    const files = { gems: [{}, {}], skills: [skill(about), skill(said)] }
    expect(gemTextsOf(files, { S: { skill: 'S', about } }).abouts).toEqual(abouts)
  })
})
