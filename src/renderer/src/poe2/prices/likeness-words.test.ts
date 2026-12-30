import { expect, it } from 'vitest'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { textsIn } from '../i18n/texts'
import { sayAlikeShort, sayLikeness } from './likeness-words'

const worth: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  low: 5,
  high: 5,
  currency: 'divine',
  trust: 'low',
  why: 'set-apart',
  sellers: 10,
  total: 719,
  at: 0,
  league: 'Pretend League',
  search: {
    status: { option: 'securable' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  atLeast: true,
  alike: { in: 6, of: 6 },
  lacks: [{ is: 'fractured' }]
}

it('over the game never says that nothing is missing beside a value that is only from there up', () => {
  expect(sayAlikeShort(worth, textsIn('pt'))).toEqual(['Falta comparar: linha fraturada'])
  expect(sayAlikeShort(worth, textsIn('en'))).toEqual(['Not compared: a fractured line'])
})

it('says in the app and over the game what a few that have it ask, in their own coin', () => {
  const asked = {
    ...worth,
    closest: { low: 0.86, high: 1, currency: 'divine' },
    currency: 'exalted'
  } as const
  const [pt, en] = [textsIn('pt'), textsIn('en')]
  expect(sayAlikeShort(asked, pt)).toEqual([
    'Os mais parecidos pedem de 0,86 a 1 Divine',
    'Falta comparar: linha fraturada'
  ])
  expect(sayAlikeShort(asked, en)).toEqual([
    'The most alike ask 0.86 to 1 Divine',
    'Not compared: a fractured line'
  ])
  expect(sayLikeness(asked, pt)).toContain('Os mais parecidos pedem de 0,86 a 1 Divine')
})

it('over the game says how many are missing before a name that may be cut', () => {
  const long = { is: 'line', text: '38% increased Energy Shield Recharge Rate' } as const
  const many = { ...worth, lacks: [long, { is: 'fractured' }, { is: 'sockets' }] } as const
  const asked = { ...many, closest: { low: 6, high: 7 } }
  expect(sayAlikeShort(asked, textsIn('pt'))[1]).toBe(`Falta comparar 3 coisas: ${long.text}`)
  expect(sayAlikeShort(asked, textsIn('en'))[1]).toBe(`3 things not compared: ${long.text}`)
  expect(sayAlikeShort(many, textsIn('pt'))).toEqual([
    `Falta comparar 3 coisas: ${long.text}, linha fraturada`
  ])
})
