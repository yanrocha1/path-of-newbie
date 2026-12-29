import { expect, it } from 'vitest'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { textsIn } from '../i18n/texts'
import { sayAlikeShort } from './likeness-words'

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
  expect(sayAlikeShort(worth, textsIn('pt'))).toBe('Falta comparar: linha fraturada')
  expect(sayAlikeShort(worth, textsIn('en'))).toBe('Not compared: a fractured line')
})
