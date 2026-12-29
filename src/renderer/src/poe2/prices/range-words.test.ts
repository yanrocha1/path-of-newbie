import { expect, it } from 'vitest'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { textsIn } from '../i18n/texts'
import { sayWorth } from './price-words'

const pt = textsIn('pt')
const search = {
  status: { option: 'securable' },
  stats: [],
  filters: { type_filters: { filters: {} } }
} as const
const range: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  low: 18,
  high: 50,
  currency: 'divine',
  sellers: 3,
  total: 7,
  trust: 'low',
  why: 'curve-apart',
  at: 0,
  league: 'L',
  search
}

it('a guess is told as one, never as the value', () => {
  const guess = { low: 20, middle: 32, high: 70, currency: 'divine' } as const
  const said = sayWorth({ is: 'looking', search, guess }, pt)
  expect(said.value).toBe(
    'estimativa: por volta de 32 Divine, entre 20 e 70; vendo no site de trocas…'
  )
  expect(said.known).toBe(false)
  expect(sayWorth({ is: 'looking', search }, pt).value).toBe('vendo no site de trocas…')
})

it('a guess too wide is only about how much, with low trust', () => {
  const guess = { low: 14.4, middle: 31.9, high: 70.7, currency: 'divine' } as const
  expect(sayWorth({ is: 'looking', search, guess }, pt).value).toBe(
    'estimativa: por volta de 32 Divine, confiança baixa; vendo no site de trocas…'
  )
  expect(sayWorth({ is: 'looking', search, guess }, textsIn('en')).value).toMatch(
    /^an estimate: around 32 Divine, low confidence; /
  )
})

it('when the search and the curve are far apart there is only the range, with little trust', () => {
  expect(sayWorth(range, pt)).toMatchObject({
    value: '18 a 50 Divine',
    trust: 'confiança baixa',
    why: 'Peças com defesa parecida pedem outro preço'
  })
  expect(sayWorth({ ...range, atMost: true }, pt)).toMatchObject({
    title: 'worthTitle',
    value: 'até 50 Divine'
  })
})
