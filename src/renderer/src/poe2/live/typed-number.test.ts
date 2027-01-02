import { expect, it } from 'vitest'
import { typedNumber } from './typed-number'

const number = (value: number) => ({ is: 'number', value })

it.each([
  ['65', 65],
  [' 65% ', 65],
  ['-12 %', -12],
  ['1.234', 1234],
  ['1,234', 1234],
  ['11 454', 11454],
  ['11454', 11454]
])('reads %s', (written, value) => {
  expect(typedNumber(written, false)).toEqual(number(value))
})

it('takes of a resistance the number in parentheses', () => {
  expect(typedNumber('75% (90%)', true)).toEqual(number(90))
  expect(typedNumber('75 (90)', true)).toEqual(number(90))
  expect(typedNumber('75% (90%)', false).is).toBe('wrong')
})

it('refuses at once what is no whole number, and says why', () => {
  for (const written of ['65,5', '65.5', '0.25%', '75% (90,5%)']) {
    expect(typedNumber(written, true)).toEqual({ is: 'wrong', why: 'matchWholeOnly' })
  }
  for (const written of ['abc', '-', '6 5', '1.23.456', '12345678', '75% (90']) {
    expect(typedNumber(written, true)).toEqual({ is: 'wrong', why: 'matchOnlyNumber' })
  }
  expect(typedNumber('  ', true)).toEqual({ is: 'empty' })
})
