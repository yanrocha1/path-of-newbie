import { expect, it } from 'vitest'
import { ENGLISH_WORDS, gameWords } from '../../../../shared/poe2/game-language'
import type { ToGameGem, ToGameLook } from '../../../../shared/poe2/to-game'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { textsIn } from '../i18n/texts'
import { entryWords } from './entry-words'

const stay = { from: 1, to: 100 }
const point = (node: number, attribute: 'str' | null = null) =>
  ({ key: `p${node}`, node, weaponSet: 0, attribute, ...stay }) as const
const gem = (name: string, more: Partial<ToGameGem> = {}): ToGameGem => ({
  key: name,
  name,
  level: 12,
  quality: 0,
  why: null,
  ...stay,
  ...more
})
const node = (id: number, name: string, kind: string) => ({ id, name, kind, stats: ['+5 to Life'] })

const LOOK: ToGameLook = {
  id: 'invented',
  name: 'Invented',
  stages: [],
  isGuessed: false,
  points: [point(1), point(2), point(3), point(4, 'str')],
  pointGains: { 'Big One': [{ stat: 'damage', before: 50, after: 1060 }] },
  swapsAt: 100,
  skills: [
    {
      ...gem('Contagion', { quality: 10 }),
      supports: [gem('Unknown'), gem('Swift', { why: { from: 'author', text: 'Mais rápido' } })]
    }
  ],
  items: [
    {
      key: 'ring',
      place: 'Ring 1',
      unique: null,
      base: 'Ruby Ring',
      rarity: 'RARE',
      lines: ['+5 to Life'],
      why: null,
      ...stay
    }
  ],
  left: {
    jewels: 0,
    metaGems: [],
    supports: [],
    gemsOff: 0,
    gemsUnknown: 0,
    points: 0,
    runes: 0,
    items: 0,
    stages: [],
    ascendancy: false
  },
  written: null,
  hasPlace: true,
  offers: false,
  mayFollow: true
}

it('keeps what the author wrote about a point', () => {
  const said = { ...point(4, 'str'), why: { from: 'author', text: 'Take it early' } } as const
  const told = entryWords(
    { ...LOOK, points: [said], skills: [], items: [] },
    { texts: textsIn('en'), words: ENGLISH_WORDS, gems: {}, tree: null }
  )
  expect(told).toEqual({ about: 'Build from Path of Newbie.', p4: 'Take it early' })
})

it('gives the reason only where it is known, else what it does, in the language of the game', () => {
  const words = gameWords({
    version: 'invented',
    names: {
      bases: { 'Ruby Ring': 'Anel de Rubi' },
      uniques: {},
      gems: {},
      points: {},
      words: { Strength: 'Força' }
    },
    abouts: { Contagion: 'Espalha caos.' },
    lines: [],
    phrases: []
  })
  const tree = {
    nodes: {
      1: node(1, 'Small', 'small'),
      2: node(2, 'Big One', 'notable'),
      3: node(3, 'Other', 'keystone'),
      4: node(4, 'Attribute', 'small')
    }
  } as unknown as Poe2CompactTree
  const gems = {
    Contagion: { about: 'Spreads chaos.', type: '', req: [0, 0, 0], best: 1, parts: [] }
  } as const
  expect(entryWords(LOOK, { texts: textsIn('pt'), words, gems, tree })).toEqual({
    about: 'Build do Path of Newbie.',
    p2: 'Veio de uma troca aceita no app. Dano por segundo: 50 → 1.060',
    p3: '+5 to Life',
    p4: 'Força',
    Contagion: 'Espalha caos.\nNível 12 na build, qualidade 10%',
    Swift: 'Mais rápido',
    ring: 'Anel de Rubi\n+5 to Life'
  })
})

it('names no swap for a point of a repeated name, or of a stage the swap did not change', () => {
  const tree = {
    nodes: { 1: node(1, 'Cold Damage', 'small'), 2: node(2, 'Cold Damage', 'small') }
  } as unknown as Poe2CompactTree
  const gains = [{ stat: 'damage', before: 50, after: 60 }] as const
  const told = (points: ToGameLook['points']): string[] =>
    Object.keys(
      entryWords(
        { ...LOOK, points, pointGains: { 'Cold Damage': gains }, skills: [], items: [] },
        { texts: textsIn('en'), words: ENGLISH_WORDS, gems: {}, tree }
      )
    ).filter((key) => key !== 'about')
  expect(told([point(1)])).toEqual(['p1'])
  expect(told([point(1), point(2)])).toEqual([])
  expect(told([{ ...point(1), to: 40 }])).toEqual([])
})
