import { expect, it } from 'vitest'
import type { CopiedItemCard, CopiedServes } from '../../../../shared/poe2/copied-item'
import { textsIn } from '../i18n/texts'
import { copiedResult } from './copied-item.fixture'
import { sayCopied } from './copied-words'
import { sayServes } from './serves-words'

const serves: CopiedServes = {
  className: 'lich',
  isAnother: false,
  gain: { what: 'damage', percent: 12 },
  ready: false
}
const pt = textsIn('pt')
const worth = (low: number, weak = false) =>
  ({
    is: 'range',
    low,
    high: low,
    currency: 'exalted',
    trust: weak ? 'low' : 'high',
    why: 'spread',
    sellers: 9,
    total: 9
  }) as never
const said = (
  more: Pick<CopiedItemCard, 'worth'>,
  answer: 'not-better' | 'trade-off' = 'not-better'
) => {
  const card = { result: copiedResult({ answer }), ...more }
  return [sayCopied(card, pt).answer, sayCopied({ ...card, serves }, pt).answer]
}

it('says to keep it only in place of selling it or leaving it', () => {
  expect(said({ worth: worth(20) })).toEqual(['Vale vender', 'Guarde'])
  expect(said({ worth: worth(0.2) })).toEqual(['Pode descartar', 'Guarde'])
  expect(said({ worth: worth(20, true) })).toEqual(['Talvez valha vender', 'Talvez valha vender'])
  expect(said({ worth: worth(20) }, 'trade-off')).toEqual(['Você decide', 'Você decide'])
})

it('says that the number is over the finished build when it is', () => {
  expect(sayServes(serves, pt)).toBe('Guarde para a sua Lich: +12% de dano')
  expect(sayServes({ ...serves, ready: true }, pt)).toBe(
    'Guarde para a sua Lich: +12% de dano sobre a build pronta'
  )
  expect(sayServes({ ...serves, className: 'invoker', gain: null, ready: true }, pt)).toBe(
    'Guarde para o seu Invoker: melhora a build pronta'
  )
})
