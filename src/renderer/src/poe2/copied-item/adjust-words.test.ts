import { expect, it } from 'vitest'
import { textsIn } from '../i18n/texts'
import { isTooBig, readNumber, sayLeft, writeNumber } from './adjust-words'
import { copiedCard, copiedWorth } from './copied-item.fixture'
import { askAboutCopied } from './copied-question'

const [pt, en] = [textsIn('pt'), textsIn('en')]

it('reads back every least as it wrote it, in both languages', () => {
  for (const texts of [pt, en]) {
    for (const value of [1, 7.2, 11.45, 1200, 12_345.5]) {
      expect(readNumber(writeNumber(value, texts), texts)).toBe(value)
    }
  }
  expect([readNumber('1.200', pt), readNumber('1,200', en)]).toEqual([1200, 1200])
  expect([readNumber('7.5', pt), readNumber('7,5', en)]).toEqual([7.5, 7.5])
})

it.each(['', '0', '-3', 'abc', '1e9', '9999999', '1 2'])('takes %j for no least', (said) => {
  expect(readNumber(said, pt)).toBeNull()
})

it('tells what is too big from what is no number', () => {
  const said = ['1000000', '1.000.000', '1000000,5', '9999999', '9'.repeat(400), '0', 'abc', '1e9']
  expect(said.map((one) => isTooBig(one, pt))).toEqual([
    false,
    false,
    true,
    true,
    true,
    false,
    false,
    false
  ])
})

it('never says that less is left than there is', () => {
  expect([1, 5000, 60_000, 60_001, 3_599_000, 5_400_000].map((ms) => sayLeft(ms, pt))).toEqual([
    '1 s',
    '5 s',
    '60 s',
    '2 min',
    '1 h 0 min',
    '1 h 30 min'
  ])
})

it('tells the AI both prices, each by its name, and the lines under the item', () => {
  const card = {
    ...copiedCard({}),
    worth: { ...copiedWorth, low: 5, high: 8 },
    adjusted: {
      found: {
        worth: { ...copiedWorth, low: 12, high: 18 },
        chose: [{ key: 'line # to maximum life', says: ['+55 to maximum Life'], min: 40, max: 90 }],
        total: 0,
        ads: []
      }
    }
  }
  const [question, , text] = askAboutCopied(card, pt).split(/\n\n(?=Texto|O texto|Item Class)/)
  expect(question).toMatch(/Preço do app.*5 a 8 Exalted.*Preço ajustado por mim.*12 a 18 Exalted/s)
  expect(text ?? askAboutCopied(card, pt)).toMatch(/\+55 to maximum Life \(≥ 40, ≤ 90\)$/)
  expect(askAboutCopied({ ...card, adjusted: undefined }, pt)).not.toContain('ajustado')
})
