import { describe, expect, it } from 'vitest'
import {
  affixModsBack,
  basesBack,
  halvesBack,
  linesBack,
  namesBack,
  rulesBack,
  siteLines,
  stacksBack
} from './game-text/item-translation.mjs'
import { stackPictures } from './game-text/stack-pictures.mjs'

const said = (string, more = {}) => ({ string, condition: [{}], index_handlers: [[]], ...more })
const file = (...entries) => [
  entries.map(([id, english]) => ({ ids: [id], trade_stats: [{}], English: [said(english)] })),
  entries.map(([id, , translated]) => ({ ids: [id], Portuguese: [said(translated)] }))
]
const mod = (stat, more) => ({
  domain: 'item',
  generation_type: 'suffix',
  spawn_weights: [],
  stats: [{ id: stat }],
  ...more
})
const base = (itemClass, more) => ({
  item_class: itemClass,
  tags: [itemClass],
  release_state: 'released',
  ...more
})
const back = (files, { mods = {}, bases = {}, uniques = [], runes = [] }) =>
  rulesBack(linesBack(files, { mods, bases, isUsed: () => true }), {
    uniques,
    runes,
    classNames: { bow: 'Bows', staff: 'Staves', ring: 'Rings' }
  })

// Made-up texts in the shape of the real files.
describe('the way back from the translated texts', () => {
  it('keeps one sentence as it is, without saying where', () => {
    expect(back([file(['one', '{0}% of Luck', '{0}% de sorte'])], {})).toEqual([
      ['{0}% de sorte', '{0}% of Luck']
    ])
  })

  it('keeps both of one translation, each with the items that have it', () => {
    const files = [
      file(['one', '{0}% of Luck', '{0}% de sorte'], ['two', '{0}% of Fortune', '{0}% de sorte'])
    ]
    const found = back(files, {
      mods: {
        a: mod('one', { spawn_weights: [{ tag: 'ring', weight: 1 }] }),
        // Only what a base brings by itself.
        b: mod('two', { generation_type: 'unique' })
      },
      bases: { r: base('ring'), s: base('staff', { implicits: ['b'] }) },
      uniques: [{ name: 'Old One', lines: ['7% of Fortune'] }]
    })
    const where = Object.fromEntries(found.map(([, english, , place]) => [english, place]))
    expect(where['{0}% of Luck']).toMatchObject({ classes: ['Rings'], uniques: [] })
    expect(where['{0}% of Fortune']).toMatchObject({ classes: ['Staves'], uniques: ['Old One'] })
  })

  it('keeps both names of one translation', () => {
    const pair = [
      { a: { name: 'Ruin' }, b: { name: 'Havoc' }, c: { name: 'Calm' } },
      { a: { name: 'Ruína' }, b: { name: 'Ruína' }, c: { name: 'Calma' } }
    ]
    expect(namesBack([{ pair }])).toEqual({ Ruína: ['Ruin', 'Havoc'], Calma: 'Calm' })
  })

  it('keeps what the mods of two names of one translation say', () => {
    const mods = {
      a: mod('one', { name: 'Strong', text: '+(5-8) to [Luck|Luck]' }),
      b: mod('two', { name: 'Tough', text: '-(20-10)% to Luck' }),
      c: mod('three', { name: 'Calm', text: '9% of Luck' })
    }
    expect(affixModsBack(mods, { Forte: ['Strong', 'Tough'], Calmo: 'Calm' })).toEqual({
      Strong: [['# to luck', [[5, 8]]]],
      Tough: [['#% to luck', [[10, 20]]]]
    })
  })

  it('keeps what two bases of one name ask', () => {
    const bases = [
      {
        a: base('bow', { name: 'Old Bow', requirements: { level: 4, dexterity: 9 } }),
        b: base('bow', { name: 'Aged Bow' }),
        c: base('bow', { name: 'Never Out', release_state: 'unreleased' })
      },
      { a: { name: 'Arco Velho' }, b: { name: 'Arco Velho' }, c: { name: 'Nunca' } }
    ]
    expect(basesBack(bases, { bow: 'Bows' })).toEqual({
      'Arco Velho': [
        ['Old Bow', 'Bows', 4, 0, 9, 0],
        ['Aged Bow', 'Bows', 0, 0, 0, 0]
      ]
    })
  })

  it('tells the mods that say less than the English ones, and who has them', () => {
    const spirit = (text) => ({
      a: mod('spirit', { spawn_weights: [{ tag: 'secret', weight: 1 }], text })
    })
    const both = spirit('+(40-60) to Luck\n(6-10)% increased Fortune')
    const known = [
      { name: 'Lucky One', tags: ['secret'] },
      { name: 'Other', tags: ['open'] }
    ]
    expect(halvesBack([both, spirit('+(40–60) de sorte')], known)).toEqual([
      ['# de sorte', ['Lucky One']]
    ])
    const whole = spirit('+(40–60) de sorte\n(6–10)% de fortuna')
    expect(halvesBack([both, whole], known)).toEqual([])
    expect(() => halvesBack([both, spirit('+(40–60) de sorte')], [])).toThrow('says less')
  })
})

describe('what comes in piles', () => {
  const one = (id, en, pt, image = id) => ({ group: 'Made up', id, en, pt, image })

  it('keeps both of two with one translated name, and each level by itself', () => {
    expect(
      stacksBack([
        one('a', 'Old Shard', 'Caco'),
        one('b', 'New Shard', 'Caco'),
        one('c', 'Flux (Level 1)', 'Fluxo (Nível 1)'),
        one('d', 'Flux (Level 2)', 'Fluxo (Nível 2)')
      ])
    ).toEqual({
      Caco: ['Old Shard', 'New Shard'],
      'Fluxo (Nível 1)': 'Flux (Level 1)',
      'Fluxo (Nível 2)': 'Flux (Level 2)',
      Fluxo: 'Flux'
    })
  })

  it('never gives the picture of one to another', () => {
    const pack = (image) => image
    expect(
      stackPictures(
        [
          one('a', 'Flux (Level 1)', '', 'same'),
          one('b', 'Flux (Level 2)', '', 'same'),
          one('c', 'Stone (Tier 1)', '', 'first'),
          one('d', 'Stone (Tier 2)', '', 'second')
        ],
        pack
      )
    ).toEqual({
      'Flux (Level 1)': 'same',
      'Flux (Level 2)': 'same',
      Flux: 'same',
      'Stone (Tier 1)': 'first',
      'Stone (Tier 2)': 'second'
    })
    const twice = [one('a', 'Shard', '', 'first'), one('b', 'Shard', '', 'second')]
    expect(() => stackPictures(twice, pack)).toThrow(/Two of the list/)
    expect(() => stackPictures([one('a', 'Shard', '')], () => null)).toThrow(/no address/)
  })
})

// Made-up lines in the shape of the site's list.
describe('the lines only the list of the site has', () => {
  const known = {
    lines: [['{0}% de sorte', '{0}% of Luck']],
    phrases: [['Atribui {name}', 'Allocates {name}', 'points']],
    points: { Sorte: 'Luck' }
  }
  const back = (...pairs) => siteLines(pairs, known, new Set(['# Lucky Modifiers']))

  it('are kept with the sign and without the list, as an item writes them', () => {
    expect(
      back(['#% to Joy', '#% à Alegria'], ['#% more Sun (Sunny)', '#% mais Sol (Sol)'])
    ).toEqual([
      ['{0:+}% à Alegria', '{0:+}% to Joy'],
      ['{0}% mais Sol (Sol)', '{0}% more Sun (Sunny)']
    ])
    expect(back(['#% found (Gold Piles)', '#% achado (Pilhas de ouro)'])).toEqual([
      ['{0}% achado', '{0}% found']
    ])
  })

  it('are left out when known, of no item, or when it is not sure what they say', () => {
    expect(
      back(
        ['#% of Fortune', '#% de sorte'],
        ['Allocates Luck', 'Atribui Sorte'],
        ['# Lucky Modifiers', '# Modificadores Sortudos'],
        ['Gain # Sun every # days', 'A cada # dias ganha # de Sol'],
        ['#% rare Joy', '#% de alegria |rara'],
        ['One Moon', 'Uma lua'],
        ['One Satellite', 'Uma lua']
      )
    ).toEqual([])
  })
})
